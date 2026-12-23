import { takeFromLocal } from "../storage/takeFromLocal";
import { state } from "../state";
import { renderQuiz } from "./renderQuiz";
import { renderResult } from "./renderResult";
import { addWrong, removeWrong } from "./wrongQuest";

export function showQuiz() {
    const innerQuiz = document.getElementById("innerQuiz")

    // const singleQuiz = document.querySelector(".single-quiz");
    const id = state.currentQuiz.id;
    const quiz = takeFromLocal(id);
    const questions = quiz.questions;

    let html = "";
    const currentQuestion = state.currentQuiz.currentQuestion;
    const maxQuest = state.currentQuiz.maxQuest;



    html = `
        <button class="going-back">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
            class="lucide lucide-arrow-big-left-icon lucide-arrow-big-left">
            <path
                d="M10.793 19.793a.707.707 0 0 0 1.207-.5V16a1 1 0 0 1 1-1h6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-6a1 1 0 0 1-1-1V4.707a.707.707 0 0 0-1.207-.5l-6.94 6.94a1.207 1.207 0 0 0 0 1.707z" />
            </svg>
            <span>Back</span>
        </button>

        <div class="single-quiz">
            <h4>Câu ${currentQuestion + 1}/${maxQuest}</h4>
            <h3>${questions[currentQuestion].question}</h3>
            <div class="choice-group">
                <button class="choice-btn" data-action="check" data-id=0>${questions[currentQuestion].answers[0]}</button>
                <button class="choice-btn" data-action="check" data-id=1>${questions[currentQuestion].answers[1]}</button>
                <button class="choice-btn" data-action="check" data-id=2>${questions[currentQuestion].answers[2]}</button>
                <button class="choice-btn" data-action="check" data-id=3>${questions[currentQuestion].answers[3]}</button>
            </div>
            </div>

            <div class="popup-overlay hidden" id="popupOverlay">
                
            </div>
            
        `;
    innerQuiz.innerHTML = html;

    const goingBack = document.querySelector(".going-back");
    goingBack.addEventListener("click", function () {
        state.currentQuiz.screen = "menu";
        renderQuiz();
    })

    const choiceGroup = document.querySelector(".choice-group");

    choiceGroup.addEventListener("click", function (event) {

        const button = event.target.closest("button");
        const correctAns = quiz.questions[currentQuestion].correct;

        if (!button) return;
        if (button.dataset.action !== "check") return;

        if (checkAnswer(button.dataset.id, correctAns) === false) {
            addWrong(currentQuestion, id);
            renderResult(false);
        } else {
            renderResult(true);
        }
    }, { once: true });

}
function checkAnswer(num, ans) {
    if (num == ans) {
        return true;
    }
    else {
        return false;
    }
}

function saveWrong(num) {

    const id = state.currentQuiz.id;

    const quiz = takeFromLocal(id);

    // Nếu chưa có thì tạo
    if (!quiz.wrong) {
        quiz.wrong = [];
    }

    // Nếu đã tồn tại thì không thêm
    if (quiz.wrong.includes(num)) {
        return;
    }

    quiz.wrong.push(num);

    localStorage.setItem(
        id,
        JSON.stringify(quiz)
    );

}