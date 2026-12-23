# Study Bloom

Công cụ ôn tập trắc nghiệm offline tối giản (PWA), hỗ trợ bảng Markdown, công thức Toán học (KaTeX), nhập file Word (.docx) và Regex tùy chỉnh.

## Cách thêm bộ đề mặc định vào hệ thống
1. Đặt file `.json` của bạn vào thư mục `questJSON/`.
2. Khai báo file đó trong `questJSON/index.json`:
   ```json
   [
     {
       "id": "default-ten-mon",
       "title": "Tên môn học hiển thị",
       "file": "ten-file.json"
     }
   ]

---

### Lưu ý nhỏ để trải nghiệm mượt nhất khi bạn đưa lên GitHub:
1. **Cách dùng Offline trên điện thoại:** Khi mở link GitHub Pages lần đầu khi có mạng, Service Worker (`sw.js`) sẽ tự tải và lưu toàn bộ web + các file trong `questJSON/` + thư viện đọc Word & KaTeX vào bộ nhớ thiết bị. Sau đó bạn bật chế độ máy bay mở app vẫn chạy bình thường.
2. **Về ký hiệu Toán trong JSON / Word:** Chỉ cần bọc công thức bằng dấu `$ ... $` (cùng dòng) hoặc `$$ ... $$` (xuống dòng căn giữa), ví dụ `$\frac{a}{b}$` hoặc `$A \leftarrow A + M$`, app sẽ render đẹp chuẩn LaTeX ngay cả khi offline.
3. **Về Regex 400+ câu:** Ở mục **Nạp đề → Nâng cao**, bạn chỉ cần chọn file `.docx` (hoặc dán 2 câu đầu), bấm **"Copy Prompt hỏi AI"** rồi gửi ChatGPT/Claude để nhận lại 1 dòng Regex duy nhất và dán vào ô Regex — trình duyệt của bạn sẽ tự tách toàn bộ 400+ câu ngay lập tức mà không tốn token AI.

study-bloom/
├── index.html
├── manifest.json
├── sw.js
├── README.md
├── assets/
│   └── icon.svg
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── db.js
│   ├── renderer.js
│   ├── parser.js
│   ├── quiz.js
│   └── dashboard.js
└── questJSON/
    ├── index.json
    └── sample-ktmt.json

## ⚠️ Disclaimer

### 1. Purpose
This website/project is provided for **learning, portfolio, and demonstration purposes**. It is not a commercial service and is not guaranteed to be suitable for production use.

### 2. No Warranty
The project is provided **"AS IS"**, without warranty of any kind, express or implied, including accuracy, reliability, availability, security, fitness for a particular purpose, and non-infringement. Features may be incomplete, change, or be removed at any time.

### 3. Limitation of Liability
**TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE AUTHOR(S) SHALL NOT BE LIABLE FOR ANY DAMAGES OR LOSSES, DIRECT OR INDIRECT, ARISING FROM THE USE OF, OR INABILITY TO USE, THIS PROJECT, INCLUDING DATA LOSS, SERVICE INTERRUPTION, OR SECURITY INCIDENTS.**

### 4. Demo Data and Privacy
Do **not** enter real personal, financial, or sensitive information into any demo instance of this project. [The demo does not intentionally collect personal data beyond what is needed to function.] If you deploy this project yourself, **you** are the data controller and are responsible for privacy, data protection, and security compliance.

### 5. Self-Hosting and Secrets
If you clone and deploy this project, you are responsible for configuring your own backend, database, and API keys. Never commit secrets (API keys, tokens, passwords, `.env` files) to a public repository. Review the code and the security settings (for example database access rules) before going live. The author is not responsible for any leak, abuse, or cost resulting from your deployment.

### 6. Third-Party Content and Services
This project may use third-party libraries, fonts, images, icons, APIs, or services, each governed by its own license and terms. The MIT License of this project applies **only to the original code** written by the author, not to third-party assets or to any content owned by others. External links are provided for convenience; the author is not responsible for their content.

### 7. No Professional Advice
Any information shown in this project is for general reference only and is not professional (legal, medical, financial, or academic) advice.

### 8. Trademarks and Affiliation
Any product names, brands, or logos mentioned belong to their owners and are used for identification only. This project is not affiliated with or endorsed by them.

### 9. No Support Obligation
The author has no obligation to provide support, maintenance, or updates, and may modify or discontinue the project at any time.

### 10. Takedown Requests
If you believe any content in this project infringes your rights, please contact **[your email]** or open an issue, and I will review and respond promptly.
