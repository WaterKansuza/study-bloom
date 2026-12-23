// Source - https://stackoverflow.com/a/36947750
// Posted by Ajay Singh, modified by community. See post 'Timeline' for change history
// Retrieved 2026-05-20, License - CC BY-SA 4.0
export function initTimer() {
    let html = `
      <h1 class="char-timer">Timer</h1>
      <div class="timeChar">
        <span id="hour"></span>
        <span id="min">00</span>
        :
        <span id="sec">00</span>
      </div>

      <div class="timer-button">

        <button class="btn-start" id="startButton">
          <span class="time-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
              class="lucide lucide-play-icon lucide-play">
              <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
            </svg>
          </span>
          <span class="time-label">Start</span>
        </button>

        <button class="btn-pause" id="pauseButton">
          <span class="time-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
              class="lucide lucide-pause-icon lucide-pause">
              <rect x="14" y="3" width="5" height="18" rx="1" />
              <rect x="5" y="3" width="5" height="18" rx="1" />
            </svg>
          </span>
          <span class="time-label">Pause</span>
        </button>

        <button class="btn-resume" id="resumeButton">
          <span class="time-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
              class="lucide lucide-play-icon lucide-play">
              <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
            </svg>
          </span>
          <span class="time-label">Resume</span>
        </button>

        <button class="btn-reset" id="resetButton">
          <span class="time-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
              class="lucide lucide-rotate-ccw-icon lucide-rotate-ccw">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </span>
          <span class="time-label">Reset</span>
        </button>
        <!-- <input id="startButton" type="button" value="Start">
                <input id="pauseButton" type="button" value="Pause">
                <input id="resumeButton" type="button" value="Resume">
                <input id="resetButton" type="button" value="Reset"> -->

        <!-- <input id="restartButton" type="button" value="Restart"> -->
      </div>
      `;
    timerPage.innerHTML = html;
    timerFunc();
}
function timerFunc() {
    const startButton = document.getElementById("startButton")
    const pauseButton = document.getElementById("pauseButton")
    const resumeButton = document.getElementById("resumeButton")
    const resetButton = document.getElementById("resetButton")

    function hideLayer(button) {
        button.style.display = "none"
    }
    function showButton(button) {
        button.style.display = "block"
    }


    var Clock = {
        totalSeconds: 0,
        start: function () {
            if (!this.interval) {
                var self = this;
                function pad(val) {
                    return val > 9 ? val : "0" + val;
                }
                function hour(val) {
                    return val > 0 ? val + " :" : "";
                }
                this.interval = setInterval(function () {
                    self.totalSeconds += 1;

                    document.getElementById("hour").innerHTML = hour(Math.floor(self.totalSeconds / 3600));
                    document.getElementById("min").innerHTML = pad(Math.floor(self.totalSeconds / 60 % 60));
                    document.getElementById("sec").innerHTML = pad(parseInt(self.totalSeconds % 60));
                }, 1000);
            }
        },

        reset: function () {
            Clock.totalSeconds = 0;
            clearInterval(this.interval);
            document.getElementById("min").innerHTML = "00";
            document.getElementById("sec").innerHTML = "00";
            delete this.interval;
        },
        pause: function () {
            clearInterval(this.interval);
            delete this.interval;
        },

        resume: function () {
            this.start();
        },

        restart: function () {
            this.reset();
            Clock.start();
        }
    };

    hideLayer(pauseButton)
    hideLayer(resumeButton)

    startButton.addEventListener("click", function () {
        Clock.start();
        hideLayer(startButton)
        showButton(pauseButton)
    });
    pauseButton.addEventListener("click", function () {
        Clock.pause();
        hideLayer(pauseButton)
        showButton(resumeButton)
    });
    resumeButton.addEventListener("click", function () {
        Clock.resume();
        showButton(pauseButton)
        hideLayer(resumeButton)
    });
    resetButton.addEventListener("click", function () {
        Clock.reset();
        showButton(startButton)
        hideLayer(pauseButton)
        hideLayer(resumeButton)
    });
    // document.getElementById("restartButton").addEventListener("click", function () { Clock.restart(); });


} 