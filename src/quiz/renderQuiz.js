import { state } from "../state";
import { initQuizMenu } from "../pages/quizMenu";
import { showQuiz } from "./showQuiz";
import { renderResult } from "./renderResult";
import { renderDoingAgain } from "./renderDoingAgain";

const quizPage = document.getElementById("quizPage");
const innerQuiz = document.getElementById("innerQuiz")

export function renderQuiz() {
    switch (state.currentQuiz.screen) {
        case "menu":
            showPage(quizPage);
            initQuizMenu();
            break;

        case "playing":
            showPage(innerQuiz);
            showQuiz();
            break;

        case "again":
            showPage(innerQuiz);
            renderDoingAgain();
            break;

        case "none":
            hideAllPages();
            break;
    }
};

function hideAllPages() {
    quizPage.style.display = "none";
    innerQuiz.style.display = "none";
}

function showPage(page) {
    hideAllPages();
    page.style.display = "block";
}
