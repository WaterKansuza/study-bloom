import { openPopup, closePopup } from "../components/popup.js";
import { takeFromLocal } from "../storage/takeFromLocal";
import { state } from "../state";
import { renderQuiz } from "./renderQuiz";
import { addWrong, removeWrong } from "./wrongQuest";

export function renderDoingAgain() {
    const innerQuiz = document.getElementById("innerQuiz");
    const wrongList = buildAllWrongState();

    if (!wrongList.length) {
        let goingbackBtnHtml = `
        <div class="going-back">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                  class="lucide lucide-arrow-big-left-icon lucide-arrow-big-left">
                  <path
                    d="M10.793 19.793a.707.707 0 0 0 1.207-.5V16a1 1 0 0 1 1-1h6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-6a1 1 0 0 1-1-1V4.707a.707.707 0 0 0-1.207-.5l-6.94 6.94a1.207 1.207 0 0 0 0 1.707z" />
                </svg>
            </div>
        `;

        innerQuiz.innerHTML = `
            

            <div class="single-quiz empty-state">
                <div class="empty-state-icon">🎯</div>
                <h3>Bạn đã làm xong tất cả câu sai</h3>
                <h4>Hãy quay lại menu để luyện tập một bộ câu hỏi mới.</h4>
                <div class="quiz-bottom-btn">
                <button class="empty-state-btn" data-action="back-to-menu">
                    Quay lại menu
                </button>
                </div>
            </div>
        `;

        const goingBack = document.querySelector(".going-back");
        if (goingBack) {
            goingBack.addEventListener("click", function () {
                returnToMenu();
            }, { once: true });
        }

        const backToMenuBtn = document.querySelector(".empty-state-btn");
        if (backToMenuBtn) {
            backToMenuBtn.addEventListener("click", function () {
                returnToMenu();
            }, { once: true });
        }

        return;
    }

    state.currentQuiz.wrongList = wrongList;
    state.currentQuiz.currentAgainIndex = 0;
    renderWrongQuestion();
}

function questionPart(quiz, num, current, length) {
    const currentQuestion = current;
    const questions = quiz.questions;
    const innerQuiz = document.getElementById("innerQuiz");
    const maxQuest = length;

    const html = `
        <div class="going-back">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
              class="lucide lucide-arrow-big-left-icon lucide-arrow-big-left">
              <path
                d="M10.793 19.793a.707.707 0 0 0 1.207-.5V16a1 1 0 0 1 1-1h6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-6a1 1 0 0 1-1-1V4.707a.707.707 0 0 0-1.207-.5l-6.94 6.94a1.207 1.207 0 0 0 0 1.707z" />
            </svg>
        </div>

        <div class="single-quiz">
            <h4>Câu ${currentQuestion + 1}/${maxQuest}</h4>
            <h3>${questions[num].question}</h3>
            <div class="choice-group">
                <button class="choice-btn" data-action="check" data-id=0>${questions[num].answers[0]}</button>
                <button class="choice-btn" data-action="check" data-id=1>${questions[num].answers[1]}</button>
                <button class="choice-btn" data-action="check" data-id=2>${questions[num].answers[2]}</button>
                <button class="choice-btn" data-action="check" data-id=3>${questions[num].answers[3]}</button>
            </div>
        </div>

        <div class="popup-overlay hidden" id="popupOverlay"></div>
    `;

    innerQuiz.innerHTML = html;
}

function buildAllWrongState() {
    const quizIndex = takeFromLocal("quizIndex") || [];
    const wrongList = [];

    quizIndex.forEach((id) => {
        const quiz = takeFromLocal(id);

        if (!quiz || !quiz.questions) {
            return;
        }

        const wrongState = quiz.wrong;

        if (!wrongState) {
            return;
        }

        const questionIndexes = Array.isArray(wrongState)
            ? wrongState
            : Object.keys(wrongState);

        questionIndexes.forEach((questionIndex) => {
            wrongList.push({
                quiz,
                questionIndex: Number(questionIndex),
            });
        });
    });

    return wrongList;
}

function returnToMenu() {
    state.currentQuiz.screen = "menu";
    state.currentQuiz.wrongList = [];
    state.currentQuiz.currentAgainIndex = 0;
    renderQuiz();
}

function renderWrongQuestion() {
    const innerQuiz = document.getElementById("innerQuiz");
    const wrongList = state.currentQuiz.wrongList || [];
    const currentIndex = state.currentQuiz.currentAgainIndex || 0;
    const currentWrong = wrongList[currentIndex];

    if (!currentWrong) {
        renderDoingAgain();
        return;
    }

    questionPart(currentWrong.quiz, currentWrong.questionIndex, currentIndex, wrongList.length);

    const goingBack = document.querySelector(".going-back");
    if (goingBack) {
        goingBack.addEventListener("click", function () {
            returnToMenu();
        }, { once: true });
    }

    const choiceGroup = document.querySelector(".choice-group");
    if (!choiceGroup) {
        return;
    }

    choiceGroup.addEventListener("click", function (event) {
        const button = event.target.closest("button");
        if (!button) return;

        const selectedId = Number(button.dataset.id);
        const currentWrong = state.currentQuiz.wrongList[state.currentQuiz.currentAgainIndex];
        const correctAns = currentWrong.quiz.questions[currentWrong.questionIndex].correct;

        if (selectedId === correctAns) {
            removeWrong(currentWrong.questionIndex, currentWrong.quiz.id);
            state.currentQuiz.wrongList = buildAllWrongState();

            if (!state.currentQuiz.wrongList.length) {
                //     innerQuiz.innerHTML = `
                //     <div class="going-back">
                //         <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
                //   stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                //   class="lucide lucide-arrow-big-left-icon lucide-arrow-big-left">
                //   <path
                //     d="M10.793 19.793a.707.707 0 0 0 1.207-.5V16a1 1 0 0 1 1-1h6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-6a1 1 0 0 1-1-1V4.707a.707.707 0 0 0-1.207-.5l-6.94 6.94a1.207 1.207 0 0 0 0 1.707z" />
                //         </svg>
                //     </div>
                //         <div class="single-quiz">
                //             <h3>Bạn đã làm xong tất cả câu sai.</h3>
                //         </div>
                //     `;
                renderDoingAgain();
                return;
            }

            renderAgainResult(true);
            return;
        }

        addWrong(currentWrong.questionIndex, currentWrong.quiz.id);
        renderAgainResult(false);
    }, { once: true });
}

function renderAgainResult(bool) {
    const popupOverlay = document.getElementById("popupOverlay");

    if (!popupOverlay) {
        return;
    }

    if (bool === true) {
        trueResult(popupOverlay);
    } else {
        falseResult(popupOverlay);
    }

    bottomBtn();
    openPopup(popupOverlay);

    const nextBtn = document.querySelector(".next-btn");
    if (!nextBtn) {
        return;
    }

    nextBtn.addEventListener("click", function () {
        state.currentQuiz.currentAgainIndex = (state.currentQuiz.currentAgainIndex + 1) % state.currentQuiz.wrongList.length;
        closePopup(popupOverlay);
        renderWrongQuestion();
    }, { once: true });
}

function trueResult(popupOverlay) {
    popupOverlay.innerHTML = `
        <div class="answer-label" id="resultOverlay">
            <h3>ĐÚNG ÒI! (❀❛ ֊ ❛„)♡</h3>
            <div class="quiz-bottom-btn"></div>
        </div>
    `;
}

function falseResult(popupOverlay) {
    popupOverlay.innerHTML = `
        <div class="answer-label" id="resultOverlay">
            <h3>SAIIII ( ｡ •̀ ⤙ •́ ｡ )</h3>
            <div class="quiz-bottom-btn"></div>
        </div>
    `;
}

function bottomBtn() {
    const quizBottomBtn = document.querySelector(".quiz-bottom-btn");

    if (!quizBottomBtn) {
        return;
    }

    quizBottomBtn.innerHTML = `
        <button class="next-btn">
            <h4>NEXT</h4>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-big-right-dash-icon lucide-arrow-big-right-dash"><path d="M11 9a1 1 0 0 0 1-1V4.707a.707.707 0 0 1 1.207-.5l6.94 6.94a1.207 1.207 0 0 1 0 1.707l-6.94 6.94a.707.707 0 0 1 1.207-.5V16a1 1 0 0 0-1-1H9a1 1 0 0 1-1-1v-4a1 1 0 0 1-1-1z"/><path d="M4 9v6"/></svg>
        </button>
    `;
}
