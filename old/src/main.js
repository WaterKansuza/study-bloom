// main.js

import "./loader.js";
import { state } from "./state.js";
import { render } from "./router.js";
import { initThemeToggle } from "./pages/changePage.js";

initThemeToggle();

const nav = document.getElementById("navbar");

nav.addEventListener("click", function (event) {

  const button = event.target.closest("button");

  if (!button) return;

  state.currentPage = button.dataset.page;

  render();

});

render();