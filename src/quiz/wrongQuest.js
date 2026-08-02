import { takeFromLocal } from "../storage/takeFromLocal"

export function addWrong(questionIndex, id) {
    const quiz = takeFromLocal(id);

    if (!quiz.wrong) {
        quiz.wrong = {};
    }

    if (quiz.wrong[questionIndex]) {
        quiz.wrong[questionIndex]++;

    } else {
        quiz.wrong[questionIndex] = 1;
    }

    localStorage.setItem(
        quiz.id,
        JSON.stringify(quiz)
    );
};

export function removeWrong(questionIndex, id) {

    const quiz = takeFromLocal(id);

    if (!quiz.wrong) return;

    quiz.wrong[questionIndex]--;

    if (quiz.wrong[questionIndex] <= 0) {
        delete quiz.wrong[questionIndex];
    }

    localStorage.setItem(
        quiz.id,
        JSON.stringify(quiz)
    );

}