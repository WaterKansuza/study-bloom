window.addEventListener("load", () => {
    const loader = document.querySelector(".custom-loader");

    setTimeout(() => {
        loader.classList.add("custom-loader--hidden");

        loader.addEventListener("transitionend", () => {
            loader.remove();
        }, { once: true });
    }, 500);
});