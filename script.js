const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.16 },
);

document.querySelectorAll(".reveal").forEach((section) => {
  revealObserver.observe(section);
});

const spyDots = Array.from(document.querySelectorAll(".scroll-spy__dot"));
const mainSpyDots = Array.from(
  document.querySelectorAll(".scroll-spy__dot:not(.scroll-spy__dot--mini)"),
);
const miniSpyDots = Array.from(
  document.querySelectorAll(".scroll-spy__dot--mini"),
);
const spySections = Array.from(document.querySelectorAll("[data-spy-section]"));
const scrollSpy = document.querySelector(".scroll-spy");
const scrollProgress = document.querySelector(".scroll-spy__progress");
const themeToggle = document.querySelector(".theme-toggle");
const themeToggleText = document.querySelector(".theme-toggle__text");
const themeFavicon = document.getElementById("theme-favicon");
const telegramFloat = document.querySelector(".telegram-float");
const skillsSection = document.getElementById("skills");
const imagePreviewModal = document.querySelector(".image-preview-modal");
const imagePreviewImage = document.querySelector(".image-preview-modal__image");
const imagePreviewContent = document.querySelector(
  ".image-preview-modal__content",
);
const imagePreviewCaption = document.querySelector(
  ".image-preview-modal__caption",
);
const imagePreviewTriggers = Array.from(
  document.querySelectorAll("[data-preview-src]"),
);
let progressFrame = 0;
let isDraggingProgress = false;
let isScrolling = false;
let preserveProgressAfterProgrammaticScroll = false;
let scrollSettleTimer = 0;
let lastProgrammaticScrollY = window.scrollY;
let activeImagePreviewTrigger = null;
let imagePreviewOpenedAt = 0;
let hasEnteredImagePreview = false;
let wasTelegramVisible = false;
let telegramIntroTimer = 0;

const getRgbChannels = (color) => {
  const match = color.match(/\d+(\.\d+)?/g);
  return match ? match.slice(0, 3).map(Number) : [0, 0, 0];
};

const updateSpyContrast = (forceIsOnLight) => {
  if (!scrollSpy) {
    return;
  }

  if (typeof forceIsOnLight === "boolean") {
    scrollSpy.classList.toggle("is-on-light", forceIsOnLight);
    return;
  }

  const [red, green, blue] = getRgbChannels(
    getComputedStyle(document.body).backgroundColor,
  );
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  scrollSpy.classList.toggle("is-on-light", luminance > 0.55);
};

const getStoredTheme = () => {
  try {
    return window.localStorage.getItem("portfolio-theme");
  } catch {
    return null;
  }
};

const storeTheme = (theme) => {
  try {
    window.localStorage.setItem("portfolio-theme", theme);
  } catch {
    // Ignore storage restrictions; the toggle still works for the current page.
  }
};

const getInitialTheme = () => {
  const storedTheme = getStoredTheme();

  if (storedTheme === "light" || storedTheme === "dark") {
    return storedTheme;
  }

  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
};

const applyTheme = (theme, shouldStore = false) => {
  const isLight = theme === "light";
  document.body.classList.toggle("theme-light", isLight);

  if (themeFavicon) {
    themeFavicon.href = isLight
      ? "images/icons/avatar-favicon-light.svg"
      : "images/icons/avatar-favicon.svg";
  }

  if (themeToggle) {
    themeToggle.setAttribute("aria-pressed", String(isLight));
    themeToggle.setAttribute(
      "aria-label",
      isLight ? "Switch to dark mode" : "Switch to light mode",
    );
  }

  if (themeToggleText) {
    themeToggleText.textContent = isLight ? "Light" : "Dark";
  }

  if (shouldStore) {
    storeTheme(theme);
  }

  updateSpyContrast(isLight);
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const getMaxScrollTop = () => {
  const documentHeight = Math.max(
    document.body.scrollHeight,
    document.documentElement.scrollHeight,
  );

  return Math.max(documentHeight - window.innerHeight, 1);
};

const getTargetScrollTop = (element) => {
  const targetTop = window.scrollY + element.getBoundingClientRect().top;
  return clamp(targetTop, 0, getMaxScrollTop());
};

const getSpyTargets = () =>
  spyDots
    .map((dot) => ({
      dot,
      target: document.getElementById(dot.dataset.scrollTarget),
    }))
    .filter(({ target }) => target);

const getSectionStops = () => {
  const targets = getSpyTargets();

  return targets.map(({ dot, target }) => ({
    scrollTop: getTargetScrollTop(target),
    navProgress: getDotNavProgress(dot),
  }));
};

const getNavProgressFromScroll = () => {
  const stops = getSectionStops();
  const scrollTop = window.scrollY;

  if (stops.length === 0) {
    return 0;
  }

  if (scrollTop <= stops[0].scrollTop) {
    return stops[0].navProgress;
  }

  const lastStop = stops[stops.length - 1];

  if (scrollTop >= lastStop.scrollTop) {
    return lastStop.navProgress;
  }

  for (let index = 0; index < stops.length - 1; index += 1) {
    const start = stops[index];
    const end = stops[index + 1];

    if (scrollTop >= start.scrollTop && scrollTop <= end.scrollTop) {
      const scrollDistance = end.scrollTop - start.scrollTop;
      const localProgress =
        scrollDistance === 0
          ? 1
          : (scrollTop - start.scrollTop) / scrollDistance;

      return (
        start.navProgress +
        (end.navProgress - start.navProgress) * localProgress
      );
    }
  }

  return lastStop.navProgress;
};

const getScrollTopFromNavProgress = (progress) => {
  const stops = getSectionStops();
  const clampedProgress = clamp(progress, 0, 1);

  if (stops.length === 0) {
    return 0;
  }

  if (clampedProgress <= stops[0].navProgress) {
    return stops[0].scrollTop;
  }

  const lastStop = stops[stops.length - 1];

  if (clampedProgress >= lastStop.navProgress) {
    return lastStop.scrollTop;
  }

  for (let index = 0; index < stops.length - 1; index += 1) {
    const start = stops[index];
    const end = stops[index + 1];

    if (
      clampedProgress >= start.navProgress &&
      clampedProgress <= end.navProgress
    ) {
      const navDistance = end.navProgress - start.navProgress;
      const localProgress =
        navDistance === 0
          ? 1
          : (clampedProgress - start.navProgress) / navDistance;

      return (
        start.scrollTop + (end.scrollTop - start.scrollTop) * localProgress
      );
    }
  }

  return lastStop.scrollTop;
};

const getTargetNavProgress = (targetName) => {
  const targets = getSpyTargets();
  const targetIndex = targets.findIndex(
    ({ dot }) => dot.dataset.scrollTarget === targetName,
  );

  if (targetIndex < 0) {
    return getNavProgressFromScroll();
  }

  return getDotNavProgress(targets[targetIndex].dot);
};

const getProgressTrackMetrics = () => {
  if (!scrollSpy || mainSpyDots.length < 2) {
    return { start: 0, end: 1 };
  }

  const trackRect = scrollSpy.getBoundingClientRect();
  const firstDotRect = mainSpyDots[0].getBoundingClientRect();
  const lastDotRect =
    mainSpyDots[mainSpyDots.length - 1].getBoundingClientRect();
  const start = firstDotRect.top + firstDotRect.height / 2 - trackRect.top;
  const end = lastDotRect.top + lastDotRect.height / 2 - trackRect.top;

  return { start, end };
};

const getDotTrackProgress = (dot) => {
  if (!scrollSpy || !dot) {
    return 0;
  }

  const trackRect = scrollSpy.getBoundingClientRect();
  const dotRect = dot.getBoundingClientRect();
  const { start, end } = getProgressTrackMetrics();
  const distance = end - start;

  if (distance === 0) {
    return 0;
  }

  const dotCenter = dotRect.top + dotRect.height / 2 - trackRect.top;
  return clamp((dotCenter - start) / distance, 0, 1);
};

const getDotNavProgress = (dot) => {
  if (!dot) {
    return 0;
  }

  if (!dot.classList.contains("scroll-spy__dot--mini")) {
    return getDotTrackProgress(dot);
  }

  const miniIndex = miniSpyDots.indexOf(dot);
  const workDot = spyDots.find(
    (candidate) => candidate.dataset.scrollTarget === "work",
  );
  const todayDot = spyDots.find(
    (candidate) => candidate.dataset.scrollTarget === "today",
  );

  if (miniIndex < 0 || !workDot || !todayDot) {
    return getDotTrackProgress(dot);
  }

  const workProgress = getDotTrackProgress(workDot);
  const todayProgress = getDotTrackProgress(todayDot);
  const localProgress = (miniIndex + 1) / (miniSpyDots.length + 1);

  return workProgress + (todayProgress - workProgress) * localProgress;
};

const setScrollProgress = (progress) => {
  if (!scrollProgress) {
    return;
  }

  const clampedProgress = clamp(progress, 0, 1);
  const { start, end } = getProgressTrackMetrics();
  const top = start + (end - start) * clampedProgress;

  scrollProgress.style.top = `${top}px`;
  scrollProgress.setAttribute(
    "aria-valuenow",
    String(Math.round(clampedProgress * 100)),
  );
};

const updateProgressFromScroll = () => {
  progressFrame = 0;
  setScrollProgress(getNavProgressFromScroll());
};

const requestProgressUpdate = () => {
  if (!progressFrame) {
    progressFrame = window.requestAnimationFrame(updateProgressFromScroll);
  }
};

const handleLayoutChange = () => {
  updateTelegramVisibility();

  if (!isScrolling || !preserveProgressAfterProgrammaticScroll) {
    requestProgressUpdate();
  }

  if (isScrolling) {
    queueProgrammaticScrollUnlock();
  }
};

const finishProgrammaticScroll = () => {
  if (!isScrolling) {
    return;
  }

  window.clearTimeout(scrollSettleTimer);
  scrollSettleTimer = 0;
  isScrolling = false;

  if (preserveProgressAfterProgrammaticScroll) {
    preserveProgressAfterProgrammaticScroll = false;
    return;
  }

  requestProgressUpdate();
};

const queueProgrammaticScrollUnlock = () => {
  window.clearTimeout(scrollSettleTimer);
  lastProgrammaticScrollY = window.scrollY;

  scrollSettleTimer = window.setTimeout(() => {
    const hasSettled = Math.abs(window.scrollY - lastProgrammaticScrollY) < 1;

    if (hasSettled) {
      finishProgrammaticScroll();
    } else {
      queueProgrammaticScrollUnlock();
    }
  }, 200);
};

const handleWindowScroll = () => {
  updateTelegramVisibility();

  if (isScrolling) {
    queueProgrammaticScrollUnlock();
    return;
  }

  requestProgressUpdate();
};

const getPointerProgress = (clientY) => {
  if (!scrollSpy) {
    return 0;
  }

  const rect = scrollSpy.getBoundingClientRect();
  const { start, end } = getProgressTrackMetrics();
  return clamp((clientY - rect.top - start) / (end - start), 0, 1);
};

const scrollToProgress = (progress) => {
  const clampedProgress = clamp(progress, 0, 1);
  window.scrollTo({
    top: getScrollTopFromNavProgress(clampedProgress),
    behavior: "auto",
  });
  setScrollProgress(clampedProgress);
};

const restartTelegramIntro = () => {
  if (!telegramFloat || !telegramFloat.classList.contains("is-visible")) {
    return;
  }

  window.clearTimeout(telegramIntroTimer);
  telegramFloat.classList.remove("is-intro");
  void telegramFloat.offsetWidth;
  telegramFloat.classList.add("is-intro");

  telegramIntroTimer = window.setTimeout(() => {
    telegramFloat.classList.remove("is-intro");
  }, 4500);
};

const updateTelegramVisibility = () => {
  if (!telegramFloat || !skillsSection) {
    return;
  }

  const skillsTop = getTargetScrollTop(skillsSection);
  const shouldShow = window.scrollY >= skillsTop - 1;

  telegramFloat.classList.toggle("is-visible", shouldShow);

  if (shouldShow && !wasTelegramVisible) {
    restartTelegramIntro();
  }

  wasTelegramVisible = shouldShow;
};

const openImagePreview = (trigger) => {
  if (
    !imagePreviewModal ||
    !imagePreviewImage ||
    !imagePreviewCaption ||
    !imagePreviewContent
  ) {
    return;
  }

  const previewTitle = trigger.dataset.previewTitle;
  const sourceImage = trigger.querySelector("img");

  imagePreviewImage.src = trigger.dataset.previewSrc;
  imagePreviewImage.alt =
    sourceImage?.alt || previewTitle || "Enlarged project preview";
  imagePreviewCaption.hidden = !previewTitle;
  imagePreviewCaption.textContent = previewTitle || "";
  activeImagePreviewTrigger = trigger;
  imagePreviewOpenedAt = Date.now();
  hasEnteredImagePreview = false;
  document.body.classList.add("has-image-preview");
  imagePreviewModal.classList.add("is-visible");
  imagePreviewModal.setAttribute("aria-hidden", "false");
};

const closeImagePreview = () => {
  if (!imagePreviewModal) {
    return;
  }

  imagePreviewModal.classList.remove("is-visible");
  imagePreviewModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("has-image-preview");
  activeImagePreviewTrigger = null;
  hasEnteredImagePreview = false;
};

applyTheme(getInitialTheme());

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("theme-light")
      ? "dark"
      : "light";
    applyTheme(nextTheme, true);
  });
}

imagePreviewTriggers.forEach((trigger) => {
  trigger.addEventListener("mouseenter", () => {
    openImagePreview(trigger);
  });

  trigger.addEventListener("focus", () => {
    openImagePreview(trigger);
  });
  trigger.addEventListener("blur", closeImagePreview);

  trigger.addEventListener("click", () => {
    if (window.matchMedia("(hover: hover)").matches) {
      return;
    }

    const wasJustOpened =
      activeImagePreviewTrigger === trigger && Date.now() - imagePreviewOpenedAt < 120;

    if (
      imagePreviewModal?.classList.contains("is-visible") &&
      !wasJustOpened
    ) {
      closeImagePreview();
    } else {
      openImagePreview(trigger);
    }
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openImagePreview(trigger);
    }
  });
});

if (imagePreviewContent) {
  imagePreviewContent.addEventListener("mouseenter", () => {
    hasEnteredImagePreview = true;
  });

  imagePreviewContent.addEventListener("mouseleave", () => {
    if (hasEnteredImagePreview) {
      closeImagePreview();
    }
  });
}

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeImagePreview();
  }
});

const setActiveSpyDot = (sectionName) => {
  spyDots.forEach((dot) => {
    const isActive = dot.dataset.scrollTarget === sectionName;

    if (isActive) {
      dot.setAttribute("aria-current", "true");
    } else {
      dot.removeAttribute("aria-current");
    }
  });
};

const spyObserver = new IntersectionObserver(
  (entries) => {
    if (isScrolling) {
      return;
    }

    const visibleEntries = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

    if (visibleEntries.length > 0) {
      setActiveSpyDot(visibleEntries[0].target.dataset.spySection);
    }
  },
  {
    rootMargin: "-42% 0px -42% 0px",
    threshold: [0, 0.12, 0.28, 0.5, 0.75],
  },
);

spySections.forEach((section) => {
  spyObserver.observe(section);
});

window.addEventListener("scroll", handleWindowScroll, { passive: true });
window.addEventListener("scrollend", () => {
  finishProgrammaticScroll();
});
window.addEventListener("resize", handleLayoutChange);
window.addEventListener("orientationchange", handleLayoutChange);
window.addEventListener("load", handleLayoutChange);

if (document.fonts) {
  document.fonts.ready.then(handleLayoutChange).catch(() => {});
}

if ("ResizeObserver" in window) {
  const layoutObserver = new ResizeObserver(handleLayoutChange);
  layoutObserver.observe(document.body);
  spySections.forEach((section) => {
    layoutObserver.observe(section);
  });
}

updateProgressFromScroll();
updateTelegramVisibility();

if (telegramFloat) {
  telegramFloat.addEventListener("pointerenter", restartTelegramIntro);
  telegramFloat.addEventListener("focus", restartTelegramIntro);
}

spyDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    const target = document.getElementById(dot.dataset.scrollTarget);

    if (target) {
      const isMiniDot = dot.classList.contains("scroll-spy__dot--mini");

      isScrolling = true;
      preserveProgressAfterProgrammaticScroll = isMiniDot;
      setActiveSpyDot(dot.dataset.scrollTarget);

      setScrollProgress(
        getTargetNavProgress(isMiniDot ? "work" : dot.dataset.scrollTarget),
      );

      queueProgrammaticScrollUnlock();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
});

if (scrollProgress) {
  scrollProgress.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    isDraggingProgress = true;
    scrollProgress.classList.add("is-dragging");
    scrollProgress.setPointerCapture(event.pointerId);
    scrollToProgress(getPointerProgress(event.clientY));
  });

  scrollProgress.addEventListener("pointermove", (event) => {
    if (!isDraggingProgress) {
      return;
    }

    event.preventDefault();
    scrollToProgress(getPointerProgress(event.clientY));
  });

  const endProgressDrag = (event) => {
    if (!isDraggingProgress) {
      return;
    }

    isDraggingProgress = false;
    scrollProgress.classList.remove("is-dragging");

    if (scrollProgress.hasPointerCapture(event.pointerId)) {
      scrollProgress.releasePointerCapture(event.pointerId);
    }

    requestProgressUpdate();
  };

  scrollProgress.addEventListener("pointerup", endProgressDrag);
  scrollProgress.addEventListener("pointercancel", endProgressDrag);

  scrollProgress.addEventListener("keydown", (event) => {
    const smallStep = 0.04;
    const largeStep = 0.14;
    const currentProgress = getNavProgressFromScroll();
    let nextProgress = currentProgress;

    if (event.key === "ArrowDown") {
      nextProgress += smallStep;
    } else if (event.key === "ArrowUp") {
      nextProgress -= smallStep;
    } else if (event.key === "PageDown") {
      nextProgress += largeStep;
    } else if (event.key === "PageUp") {
      nextProgress -= largeStep;
    } else if (event.key === "Home") {
      nextProgress = 0;
    } else if (event.key === "End") {
      nextProgress = 1;
    } else {
      return;
    }

    event.preventDefault();
    const clampedProgress = clamp(nextProgress, 0, 1);
    setScrollProgress(clampedProgress);
    window.scrollTo({
      top: getScrollTopFromNavProgress(clampedProgress),
      behavior: "smooth",
    });
  });
}
