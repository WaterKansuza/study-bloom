export function saveToLocal(quiz) {
    localStorage.setItem(quiz.id, JSON.stringify(quiz));

    const index = JSON.parse(localStorage.getItem("quizIndex")) || [];

    if (!index.includes(quiz.id)) {
        index.push(quiz.id);
    }

    localStorage.setItem("quizIndex", JSON.stringify(index));
}