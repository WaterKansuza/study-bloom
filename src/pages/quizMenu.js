import { takeFromLocal } from "../storage/takeFromLocal";
import { state } from "../state";
import { showQuiz } from "../quiz/showQuiz";
import { renderQuiz } from "../quiz/renderQuiz";

export function initQuizMenu() {
    const quizPage = document.getElementById("quizPage");
    let html = `
        <h1>Quiz</h1>
        <div class="again-btn" id="againBtn"></div>
        <div class="quiz-menu" id="quizMenu"></div>
    `;
    quizPage.innerHTML = html;
    renderAgainBtn();
    renderQuizMenu();

    quizPage.addEventListener("click", function (e) {
        const button = e.target.closest("button")
        if (!button) return;
        const id = button.dataset.id;

        switch (button.dataset.action) {

            case "open": {

                const maxQuest = takeFromLocal(id).questions.length;

                state.currentQuizId = id;
                state.currentQuiz = {
                    id: id,
                    maxQuest: maxQuest,
                    doneQuest: 0,
                    currentQuestion: 0,
                    score: 0,
                    wrong: [],
                };

                state.currentQuiz.screen = "playing";
                // showQuiz(id)
                renderQuiz();
                break;
            }

            case "delete":
                localStorage.removeItem(button.dataset.id);

                const quizIndex = takeFromLocal("quizIndex");
                const index = quizIndex.indexOf(`${button.dataset.id}`);
                if (index > -1) {
                    quizIndex.splice(index, 1);
                }
                localStorage.setItem(
                    "quizIndex",
                    JSON.stringify(quizIndex)
                );

                renderQuiz();
                break;

            case "again":
                state.currentQuiz.screen = "again";
                renderQuiz();
                break;
        }

    })


}
function renderQuizMenu() {
    const quizIndex = takeFromLocal("quizIndex");
    let html = "";
    quizMenu.innerHTML = html
    if (!quizIndex)
        return;

    quizIndex.forEach(id => {
        const quiz = takeFromLocal(id);
        if (quiz.title === "") {
            quiz.title = "Unknown";
        }
        html += `
            <div class="quiz-btn">
                <button data-action="open" class="quiz-label" data-id="${quiz.id}">
                    <h3>${quiz.title}</h3>
                </button>
                <button data-action="delete" class="quiz-delete" data-id="${quiz.id}">
                    <span>
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash2-icon lucide-trash-2"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </span>
                </button>
            </div>
        `;
    });
    quizMenu.innerHTML = html;
};

function renderAgainBtn() {
    const againBtn = document.getElementById("againBtn");
    let html = `
    <button data-action="again">
        <h3>Làm lại những câu sai</h3>
    </button>
    `;
    againBtn.innerHTML = html;
};