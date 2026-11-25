from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import time
from io import BytesIO
from pathlib import Path

from aiogram import Bot, Dispatcher, F, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from dotenv import load_dotenv

from storage import Storage
from vision import GeminiVision, VisionUnavailableError, format_assessment

MAX_IMAGE_BYTES = 5 * 1024 * 1024
REQUEST_COOLDOWN_SECONDS = 45
MAX_DAILY_VISION_CALLS = 25
logger = logging.getLogger(__name__)

PRIVACY_NOTICE = (
    "Чтобы проверить фото, бот отправит его в Google Gemini API. На бесплатном "
    "тарифе Google может использовать запросы для улучшения своих продуктов. "
    "Сам бот не сохраняет фото: в базе остаются Telegram ID, баллы, хеш фото "
    "и результат проверки. Не отправляй лица, документы и другие личные данные.\n\n"
    "Проверка оценивает только видимое на снимке и не доказывает, что отходы "
    "сданы в пункте приёма или что фото сделано у Есиля. Баллы пока нельзя "
    "обменять на скидки.\n\n"
    "Нажимая «Согласен», ты разрешаешь отправлять фотографии на проверку."
)


def consent_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Согласен, продолжить", callback_data="consent:accept")],
            [InlineKeyboardButton(text="Не согласен", callback_data="consent:decline")],
        ]
    )


def private_chat(message: Message) -> bool:
    return message.chat.type == "private"


def create_router(storage: Storage, vision: GeminiVision) -> Router:
    router = Router()

    @router.message(CommandStart())
    async def start(message: Message) -> None:
        if not private_chat(message):
            return
        if storage.has_consent(message.from_user.id):
            await message.answer(
                "Привет! Отправь фото чистого сухого вторсырья для автоматической проверки. "
                "Команды: /balance, /privacy, /delete_me."
            )
            return
        await message.answer(PRIVACY_NOTICE, reply_markup=consent_keyboard())

    @router.message(Command("privacy"))
    async def privacy(message: Message) -> None:
        if private_chat(message):
            await message.answer(PRIVACY_NOTICE, reply_markup=consent_keyboard())

    @router.callback_query(F.data == "consent:accept")
    async def accept_consent(callback: CallbackQuery) -> None:
        storage.grant_consent(callback.from_user.id)
        await callback.answer("Согласие сохранено.")
        await callback.bot.send_message(
            callback.from_user.id,
            "Готово. Теперь пришли фото чистого сухого вторсырья. "
            "Фото не сохраняется в базе проекта; результат проверки — предварительный.",
        )

    @router.callback_query(F.data == "consent:decline")
    async def decline_consent(callback: CallbackQuery) -> None:
        await callback.answer("Фото не будет отправлено на проверку.")
        await callback.bot.send_message(
            callback.from_user.id,
            "Без согласия бот не принимает фотографии. Справка: /privacy.",
        )

    @router.message(Command("balance"))
    async def balance(message: Message) -> None:
        if not private_chat(message):
            return
        current_points = storage.points_for(message.from_user.id)
        await message.answer(
            f"Твой баланс: {current_points} баллов. "
            "Награды и скидки пока не подключены."
        )

    @router.message(Command("delete_me"))
    async def delete_me(message: Message) -> None:
        if not private_chat(message):
            return
        storage.delete_user(message.from_user.id)
        await message.answer(
            "Данные проекта удалены. Для новых проверок потребуется снова принять условия."
        )

    @router.message(Command("help"))
    async def help_command(message: Message) -> None:
        if private_chat(message):
            await message.answer(
                "Отправь фото чистого сухого вторсырья.\n"
                "/balance — баланс баллов\n"
                "/privacy — обработка фото и согласие\n"
                "/delete_me — удалить данные и баллы"
            )

    @router.message(F.photo)
    async def check_photo(message: Message, bot: Bot) -> None:
        if not private_chat(message):
            return
        telegram_id = message.from_user.id
        if not storage.has_consent(telegram_id):
            await message.answer(PRIVACY_NOTICE, reply_markup=consent_keyboard())
            return

        photo = message.photo[-1]
        if photo.file_size is not None and photo.file_size > MAX_IMAGE_BYTES:
            await message.answer("Фото слишком большое. Пришли изображение до 5 МБ.")
            return

        buffer = BytesIO()
        await bot.download(photo.file_id, destination=buffer)
        image_bytes = buffer.getvalue()
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            await message.answer("Не удалось прочитать это фото. Пришли изображение до 5 МБ.")
            return

        image_sha256 = hashlib.sha256(image_bytes).hexdigest()
        if storage.has_photo(image_sha256):
            await message.answer("Это фото уже проверяли. Повторно баллы за него не начисляются.")
            return

        attempt = storage.reserve_attempt(
            telegram_id,
            now=time.time(),
            cooldown=REQUEST_COOLDOWN_SECONDS,
            daily_limit=MAX_DAILY_VISION_CALLS,
        )
        if attempt == "cooldown":
            await message.answer("Подожди немного перед следующей проверкой.")
            return
        if attempt == "daily_limit":
            await message.answer("Дневной лимит проверок исчерпан. Попробуй снова завтра.")
            return
        if attempt != "reserved":
            await message.answer(PRIVACY_NOTICE, reply_markup=consent_keyboard())
            return

        await message.answer("Проверяю фото. Это может занять несколько секунд…")
        try:
            assessment = await asyncio.to_thread(vision.inspect, image_bytes, "image/jpeg")
        except VisionUnavailableError as exc:
            logger.warning("Vision check failed: %s", type(exc.__cause__).__name__ if exc.__cause__ else "invalid response")
            await message.answer("Не удалось выполнить проверку сейчас. Попробуй позже.")
            return

        current_points = storage.save_submission(
            telegram_id=telegram_id,
            image_sha256=image_sha256,
            material=assessment.material,
            recyclable=assessment.recyclable,
            clean=assessment.clean,
            confidence=assessment.confidence,
            approved=assessment.approved,
        )
        if current_points is None:
            await message.answer("Это фото уже проверяли. Повторно баллы за него не начисляются.")
            return

        await message.answer(format_assessment(assessment, current_points))

    @router.message(F.text)
    async def text_only(message: Message) -> None:
        if not private_chat(message):
            return
        text = message.text or ""
        if "json" in text.casefold():
            await message.answer(
                "Служебные данные и формат проверки не выдаются. Я принимаю только "
                "фото вторсырья и команды /start, /balance, /privacy, /delete_me."
            )
            return
        await message.answer(
            "Я проверяю только фото вторсырья. Отправь фото или используй /help."
        )

    return router


async def run_bot(token: str, storage: Storage, vision: GeminiVision) -> None:
    bot = Bot(token=token)
    dispatcher = Dispatcher()
    dispatcher.include_router(create_router(storage, vision))
    await dispatcher.start_polling(bot)


def main() -> None:
    load_dotenv()
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not token:
        raise SystemExit("Добавь TELEGRAM_BOT_TOKEN в .env (его выдаёт @BotFather).")
    if not api_key:
        raise SystemExit("Добавь GEMINI_API_KEY в .env из Google AI Studio.")

    database_path = Path(os.getenv("DATABASE_PATH", "data/taza_esil.sqlite3"))
    storage = Storage(database_path)
    vision = GeminiVision(api_key=api_key)
    try:
        asyncio.run(run_bot(token, storage, vision))
    finally:
        storage.close()


if __name__ == "__main__":
    main()
