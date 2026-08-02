const hideLoader = () => {
  const loader = document.querySelector(".custom-loader");

  if (!loader) return;

  loader.classList.add("custom-loader--hidden");

  const removeLoader = () => {
    loader.remove();
  };

  if (getComputedStyle(loader).transitionDuration === "0s") {
    removeLoader();
    return;
  }

  loader.addEventListener("transitionend", removeLoader, { once: true });
};

if (document.readyState === "complete") {
  setTimeout(hideLoader, 500);
} else {
  window.addEventListener("load", () => {
    setTimeout(hideLoader, 500);
  }, { once: true });
}