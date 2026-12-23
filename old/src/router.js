// router.js

import { state } from "./state.js";

import {
    renderHome,
    renderTimer,
    renderMusic,
    renderQuiz,
    hideQuiz,
} from "./pages/pages.js";



export function render() {

    switch (state.currentPage) {

        case "home":
            hideQuiz();
            renderHome();
            break;

        case "timer":
            hideQuiz();
            renderTimer();
            break;

        case "music":
            hideQuiz();
            renderMusic();
            break;

        case "quiz":
            hideQuiz();
            state.currentQuiz.screen = "menu";
            renderQuiz();
            break;

    }

}