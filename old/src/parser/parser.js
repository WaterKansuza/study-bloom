export function stringToObject(text, questionRegex, chooseRegex, answerRegex) {
    const lines = text.split("\n");
    const questions = [];
    const errors = [];
    let currentQuestion = null;

    if (!questionRegex || !chooseRegex || !answerRegex) {
        return null;
    }

    for (const rawLine of lines) {
        const line = rawLine.trim();

        if (!line) {
            continue;
        }

        if (questionRegex.test(line)) {
            if (currentQuestion !== null) {
                if (currentQuestion.answers.length >= 4 && currentQuestion.correct >= 0) {
                    questions.push(currentQuestion);
                }
            }

            currentQuestion = {
                question: line,
                answers: [],
                correct: -1,
            };
        }
        else if (chooseRegex.test(line)) {
            if (currentQuestion === null) {
                errors.push({
                    line,
                    message: "Answer found before question."
                });
                continue;
            }

            if (currentQuestion.answers.length < 4) {
                currentQuestion.answers.push(line);
            }
        }
        else if (answerRegex.test(line)) {
            if (currentQuestion === null) {
                errors.push({
                    line,
                    message: "Answer found before question."
                });
                continue;
            }

            const lastChar = line.charAt(line.length - 1);
            switch (lastChar.toLowerCase()) {
                case 'a':
                    currentQuestion.correct = 0;
                    break;
                case 'b':
                    currentQuestion.correct = 1;
                    break;
                case 'c':
                    currentQuestion.correct = 2;
                    break;
                case 'd':
                    currentQuestion.correct = 3;
                    break;
                default:
                    errors.push({
                        line,
                        message: "Could not parse correct answer."
                    });
                    break;
            }
        }
        else {
            errors.push({
                line,
                message: "Unknown format"
            });
        }
    }

    if (currentQuestion !== null && currentQuestion.answers.length >= 4 && currentQuestion.correct >= 0) {
        questions.push(currentQuestion);
    }

    if (!questions.length) {
        return null;
    }

    return questions;
}