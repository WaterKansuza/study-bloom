import { openPopup, closePopup } from "../components/popup";
import { state } from "../state";
import { showQuiz } from "./showQuiz";

const resultOverlay = document.getElementById("resultOverlay");
const popupOverlay = document.getElementById("popupOverlay");

export function renderResult(bool) {
    if (bool === true) {
        openPopup(popupOverlay)
        trueResult();
        bottomBtn();
    }
    else {
        openPopup(popupOverlay)
        falseResult();
        bottomBtn();
    }

    const nextBtn = document.querySelector(".next-btn");
    const backBtn = document.querySelector(".back-btn");

    nextBtn.addEventListener("click", function () {
        state.currentQuiz.currentQuestion++;
        // state.currentQuiz.score++
        closePopup(popupOverlay);
        showQuiz();
    })
    backBtn.addEventListener("click", function () {
        state.currentQuiz.currentQuestion--;
        closePopup(popupOverlay)
        showQuiz();
    })
    // popupOverlay.addEventListener("click", function (event) {
    //     if (event.target === popupOverlay) {
    //         closePopup(popupOverlay);
    //         state.currentQuiz.currentQuestion++;
    //         showQuiz();
    //     }

    // });
};

function trueResult() {
    const resultOverlay = document.getElementById("resultOverlay");
    let html = `
    <div class="answer-label" id="resultOverlay">
        <h3>ĐÚNG ÒI! (❀❛ ֊ ❛„)♡</h3>
        <div class="quiz-bottom-btn">
        
        </div>
    </div>
    `;
    popupOverlay.innerHTML = html;
}
function falseResult() {
    const resultOverlay = document.getElementById("resultOverlay");
    let html = `
    <div class="answer-label" id="resultOverlay">
        <h3>SAIIII ( ｡ •̀ ⤙ •́ ｡ )</h3>
        <div class="quiz-bottom-btn">
        
        </div>
    </div>
    
    `;
    popupOverlay.innerHTML = html;
}

function bottomBtn() {
    const currentQuestion = state.currentQuiz.currentQuestion;
    const maxQuest = state.currentQuiz.maxQuest;
    const quizBottomBtn = document.querySelector(".quiz-bottom-btn");

    const html = `
        <button class="back-btn">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-big-left-dash-icon lucide-arrow-big-left-dash"><path d="M13 9a1 1 0 0 1-1-1V4.707a.707.707 0 0 0-1.207-.5l-6.94 6.94a1.207 1.207 0 0 0 0 1.707l6.94 6.94a.707.707 0 0 0 1.207-.5V16a1 1 0 0 1 1-1h2a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1z"/><path d="M20 9v6"/></svg>
            <h4>BACK</h4>
        </button>
        <button class="next-btn">
            <h4>NEXT</h4>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-big-right-dash-icon lucide-arrow-big-right-dash"><path d="M11 9a1 1 0 0 0 1-1V4.707a.707.707 0 0 1 1.207-.5l6.94 6.94a1.207 1.207 0 0 1 0 1.707l-6.94 6.94a.707.707 0 0 1-1.207-.5V16a1 1 0 0 0-1-1H9a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z"/><path d="M4 9v6"/></svg>
        </button>
        
    `;
    const htmlNext = `
        
        `;
    const htmlBack = `
        
    `;
    quizBottomBtn.innerHTML = html;

    const nextBtn = document.querySelector(".next-btn");
    const backBtn = document.querySelector(".back-btn");

    if (currentQuestion === 0) {
        backBtn.style.display = "none";
    }
    else if ((currentQuestion + 1) === maxQuest) {
        nextBtn.style.display = "none";
    }
}