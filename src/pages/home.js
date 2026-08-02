import { openPopup, closePopup } from "../components/popup.js";
import { extractQuestion } from "../parser/extractQuestion";
import { stringToObject } from "../parser/parser";
import { saveToLocal } from "../storage/saveToLocal";

export function initHome() {
  let html = `
    <h1>Home</h1>
      <label for="fileInput" class="upload-zone" id="uploadZone">
        <div class="uz-icon">📂</div>
        <h3>Tải lên bộ câu hỏi</h3>
        <p>Kéo & thả file Word vào đây, hoặc bấm để chọn</p>
        <span class="uz-pill">Chọn file .docx</span>
      </label>
      <input type="file" id="fileInput" accept=".xlsx,.xls,.docx,.doc">
    `;
  homePage.innerHTML = html;

  const input = document.getElementById("fileInput");
  input.addEventListener("change", async function () {
    const file = input.files[0];
    const id = Date.now().toString();
    const text = await extractQuestion(file);
    const popup = document.getElementById("popupOverlay");
    openPopup(popup);

    const defaultFormats = {
      questionRegex: /^\d+\./,
      chooseRegex: /^[a-d]\./i,
      answerRegex: /^ANSWER:/i,
    };

    function renderPreviewPopup(objects) {
      popup.innerHTML = `
        <div class="popup-input" id="popupInput">
          <h3>Enter quiz name ദ്ദി(˵ •̀ ᴗ - ˵ ) ✧</h3>
          <input placeholder="Quiz Name" class="name-input" id="nameInput">
          <h3>Quiz format</h3>
          <h3 id="questionLabel"></h3>
          <div class="choice-group">
            <button class="choice-btn" id="aBtn"></button>
            <button class="choice-btn" id="bBtn"></button>
            <button class="choice-btn" id="cBtn"></button>
            <button class="choice-btn" id="dBtn"></button>
          </div>
          <h3 id="answerLabel"></h3>
          <div class="popup-btn">
            <button id="deleteBtn">DELETE</button>
            <button id="acceptBtn">ACCEPT</button>
          </div>
        </div>
        `;

      const questionLabel = document.getElementById("questionLabel");
      const btnA = document.getElementById("aBtn");
      const btnB = document.getElementById("bBtn");
      const btnC = document.getElementById("cBtn");
      const btnD = document.getElementById("dBtn");
      const answerLabel = document.getElementById("answerLabel");
      const inputName = document.getElementById("nameInput");
      const btnDelete = document.getElementById("deleteBtn");
      const btnAccept = document.getElementById("acceptBtn");

      if (!objects || !objects.length) {
        questionLabel.innerText = "Không thể parse đúng format này";
        btnA.innerText = "";
        btnB.innerText = "";
        btnC.innerText = "";
        btnD.innerText = "";
        answerLabel.innerText = "";
        return;
      }

      const firstQuestion = objects[0];
      questionLabel.innerText = firstQuestion.question;
      btnA.innerText = firstQuestion.answers[0];
      btnB.innerText = firstQuestion.answers[1];
      btnC.innerText = firstQuestion.answers[2];
      btnD.innerText = firstQuestion.answers[3];
      answerLabel.innerText = `ANSWER: ${firstQuestion.correct + 1}`;

      btnDelete.addEventListener("click", function () {
        input.value = null;
        closePopup(popup);
      }, { once: true });

      btnAccept.addEventListener("click", function () {
        const parsedQuiz = {
          id: id,
          title: inputName.value,
          questions: objects,
          wrong: {},
        };

        saveToLocal(parsedQuiz);
        closePopup(popup);
      }, { once: true });
    }

    function showManualRegexPopup() {
      popup.innerHTML = `
        <div class="popup-input" id="popupInput">
        <div class="cant-parse">
          <h3>Không parse được format mặc định</h3>
          <p>Vui lòng nhập regex theo từng phần:</p>
          <label>Question regex</label>
          <input class="name-input" id="questionRegexInput" value="^\\d+\\.">
          <label>Choice regex</label>
          <input class="name-input" id="choiceRegexInput" value="^[a-d]\\.">
          <label>Answer regex</label>
          <input class="name-input" id="answerRegexInput" value="^ANSWER:">
          <div class="popup-btn">
            <button id="previewManualBtn">Preview</button>
            <button id="deleteBtn">DELETE</button>
          </div>
        </div>
        </div>`;

      const questionRegexInput = document.getElementById("questionRegexInput");
      const choiceRegexInput = document.getElementById("choiceRegexInput");
      const answerRegexInput = document.getElementById("answerRegexInput");
      const previewManualBtn = document.getElementById("previewManualBtn");
      const btnDelete = document.getElementById("deleteBtn");

      previewManualBtn.addEventListener("click", function () {
        try {
          const questionRegex = new RegExp(questionRegexInput.value, "m");
          const chooseRegex = new RegExp(choiceRegexInput.value, "im");
          const answerRegex = new RegExp(answerRegexInput.value, "im");

          const manualObjects = stringToObject(text, questionRegex, chooseRegex, answerRegex);

          if (!manualObjects || !manualObjects.length) {
            popup.innerHTML = `
              <div class="popup-input" id="popupInput">
                <h3>Regex không khớp với file</h3>
                <p>Vui lòng thử lại với format phù hợp hơn.</p>
                <div class="popup-btn">
                  <button id="retryManualBtn">Thử lại</button>
                  <button id="deleteBtn">DELETE</button>
                </div>
              </div>`;

            const retryManualBtn = document.getElementById("retryManualBtn");
            const retryDeleteBtn = document.getElementById("deleteBtn");

            retryManualBtn.addEventListener("click", function () {
              showManualRegexPopup();
            }, { once: true });

            retryDeleteBtn.addEventListener("click", function () {
              input.value = null;
              closePopup(popup);
            }, { once: true });

            return;
          }

          renderPreviewPopup(manualObjects);
        }
        catch (error) {
          popup.innerHTML = `
            <div class="popup-input" id="popupInput">
              <h3>Regex không hợp lệ</h3>
              <p>Vui lòng kiểm tra lại cú pháp regex.</p>
              <div class="popup-btn">
                <button id="retryManualBtn">Thử lại</button>
                <button id="deleteBtn">DELETE</button>
              </div>
            </div>`;

          const retryManualBtn = document.getElementById("retryManualBtn");
          const retryDeleteBtn = document.getElementById("deleteBtn");

          retryManualBtn.addEventListener("click", function () {
            showManualRegexPopup();
          }, { once: true });

          retryDeleteBtn.addEventListener("click", function () {
            input.value = null;
            closePopup(popup);
          }, { once: true });
        }
      }, { once: true });

      btnDelete.addEventListener("click", function () {
        input.value = null;
        closePopup(popup);
      }, { once: true });
    }

    popup.addEventListener("click", function (event) {
      if (event.target === popup) {
        input.value = null;
        closePopup(popup);
      }
    });

    const defaultObjects = stringToObject(
      text,
      defaultFormats.questionRegex,
      defaultFormats.chooseRegex,
      defaultFormats.answerRegex
    );

    if (!defaultObjects || !defaultObjects.length) {
      showManualRegexPopup();
      return;
    }

    renderPreviewPopup(defaultObjects);
  });
}
