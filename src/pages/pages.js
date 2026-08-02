import { initHome } from "./home";
import { initTimer } from "./timer.js"
import { initQuizMenu } from "./quizMenu.js";
import { state } from "../state.js";
import { showQuiz } from "../quiz/showQuiz.js";

const homePage = document.getElementById("homePage");
const timerPage = document.getElementById("timerPage");
const musicPage = document.getElementById("musicPage");
const quizPage = document.getElementById("quizPage");

export function renderHome() {
  const homePage = document.getElementById("homePage");
  showPage(homePage);
  initHome();
};

export function renderTimer() {
  const timerPage = document.getElementById("timerPage");
  showPage(timerPage);
  initTimer();
};

export function renderMusic() {
  const musicPage = document.getElementById("musicPage");
  showPage(musicPage);
  let html = `
        <h3>Music</h3>
    `;
  musicPage.innerHTML = html;
};

export function renderQuiz() {
  const quizPage = document.getElementById("quizPage");
  state.currentQuiz.screen = "menu"
  showPage(quizPage);
  initQuizMenu();
};

export function hideQuiz() {
  const innerQuiz = document.getElementById("innerQuiz");
  innerQuiz.style.display = "none";
}

function hideAllPages() {
  homePage.style.display = "none";
  timerPage.style.display = "none";
  musicPage.style.display = "none";
  quizPage.style.display = "none";
}

function showPage(page) {
  hideAllPages();
  page.style.display = "block";
}
