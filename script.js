const progressBar = document.querySelector(".scroll-progress span");
const revealItems = document.querySelectorAll(".reveal");
const scrollStory = document.querySelector(".scrolly");
const scenePanels = [...document.querySelectorAll("[data-scene-panel]")];
const sceneProgressBar = document.querySelector(".scene-progress span");
const sceneCounter = document.querySelector("#scene-current");
const toast = document.querySelector(".toast");
const botButton = document.querySelector("[data-bot-link]");
const botStatus = document.querySelector("#bot-status");
const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
let toastTimeout;
let sceneFrame = 0;

function updateScrollProgress() {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollable > 0 ? window.scrollY / scrollable : 0;
  progressBar.style.width = `${Math.min(progress * 100, 100)}%`;
}

updateScrollProgress();
window.addEventListener("scroll", updateScrollProgress, { passive: true });
window.addEventListener("resize", updateScrollProgress);

function updateSceneProgress() {
  if (!scrollStory) return;

  const storyRange = scrollStory.offsetHeight - window.innerHeight;
  const progress = storyRange > 0
    ? Math.max(0, Math.min(1, -scrollStory.getBoundingClientRect().top / storyRange))
    : 0;
  const activeIndex = Math.round(progress * (scenePanels.length - 1));

  scenePanels.forEach((panel, index) => {
    const center = index / (scenePanels.length - 1);
    const visibility = Math.max(0, 1 - Math.abs(progress - center) / 0.19);
    panel.style.opacity = String(visibility);
    panel.style.transform = `translateY(${(1 - visibility) * 22}px)`;
    panel.classList.toggle("is-active", index === activeIndex);
  });

  sceneCounter.textContent = String(activeIndex + 1).padStart(2, "0");
  sceneProgressBar.style.width = `${progress * 100}%`;
  window.riverSceneProgress = progress;
  window.dispatchEvent(new CustomEvent("river-scene-progress", { detail: { progress } }));
  sceneFrame = 0;
}

function requestSceneProgress() {
  if (!sceneFrame) sceneFrame = window.requestAnimationFrame(updateSceneProgress);
}

updateSceneProgress();
window.addEventListener("scroll", requestSceneProgress, { passive: true });
window.addEventListener("resize", requestSceneProgress);

if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.14 });

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

function closeMenu() {
  mainNav.classList.remove("is-open");
  menuButton.setAttribute("aria-expanded", "false");
}

menuButton.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("is-open");
  menuButton.setAttribute("aria-expanded", String(isOpen));
});

mainNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", closeMenu);
});

const botUsername = botButton.dataset.botUsername.trim().replace(/^@/, "");
if (/^[A-Za-z0-9_]{5,32}$/.test(botUsername)) {
  botButton.href = `https://t.me/${botUsername}`;
  botButton.target = "_blank";
  botButton.rel = "noopener noreferrer";
  botStatus.textContent = "Откроется официальный бот «Таза Есіл» в Telegram.";
} else {
  if (botUsername) {
    botStatus.textContent = "Проверьте username бота: используйте только латинские буквы, цифры и _.";
  }
  botButton.addEventListener("click", (event) => {
    event.preventDefault();
    toast.textContent = "Добавьте username Telegram-бота в data-bot-username, чтобы включить ссылку.";
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 3600);
  });
}
