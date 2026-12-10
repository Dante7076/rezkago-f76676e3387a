// ==========================================================================
// RezkaGo Custom HTML5 Cinema Player (Українська локалізація)
// Перемикання озвучок (Кубик в Кубе [RU] / Український дубляж [UA])
// та роздільних здатностей (480p / 720p) зі збереженням поточного таймкоду
// ==========================================================================

(function () {
  class CinemaSoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.nodes = [];
      this.isPlaying = false;
      this.volume = 0.7;
      this.muted = false;
      this.profile = "synthwave";
      this.voiceLang = "RU";
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.16;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    setProfile(profile, voiceLang) {
      const changed = this.profile !== profile || this.voiceLang !== voiceLang;
      this.profile = profile || "synthwave";
      this.voiceLang = voiceLang || "RU";
      if (this.isPlaying && changed) {
        this.stop();
        this.start();
      }
    }

    setVolume(vol, muted) {
      this.volume = vol;
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        const target = this.muted ? 0 : this.volume * 0.16;
        this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
      }
    }

    playSwitchChime(isUa) {
      if (!this.ensureContext() || this.muted) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(isUa ? 523.25 : 440, now);
      osc.frequency.exponentialRampToValueAtTime(isUa ? 659.25 : 554.37, now + 0.12);
      g.gain.setValueAtTime(0.08 * this.volume, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    start() {
      if (this.isPlaying) return;
      if (!this.ensureContext()) return;
      this.stop();

      const chords = {
        synthwave: this.voiceLang === "UA" ? [110, 164.81, 220, 261.63] : [98, 146.83, 196, 246.94],
        industrial: this.voiceLang === "UA" ? [82.41, 123.47, 164.81] : [73.42, 110, 146.83],
        scifi: this.voiceLang === "UA" ? [65.41, 130.81, 196, 246.94] : [58.27, 116.54, 174.61, 233.08]
      };

      const freqs = chords[this.profile] || chords.synthwave;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;
      filter.connect(this.masterGain);

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.28;
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      this.nodes.push(lfo, lfoGain, filter);

      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "sawtooth" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 5;
        g.gain.value = 0.22 / freqs.length;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.nodes.push(osc, g);
      });

      this.isPlaying = true;
    }

    stop() {
      this.nodes.forEach((n) => {
        try {
          if (typeof n.stop === "function") n.stop();
          n.disconnect();
        } catch (_) {}
      });
      this.nodes = [];
      this.isPlaying = false;
    }
  }

  class RezkaPlayer {
    constructor() {
      this.video = document.getElementById("cinemaVideo");
      this.stage = document.getElementById("videoStage");
      this.bigPlay = document.getElementById("bigPlayOverlay");
      this.btnPlay = document.getElementById("btnPlayPause");
      this.btnRew = document.getElementById("btnRewind");
      this.btnFwd = document.getElementById("btnForward");
      this.btnMute = document.getElementById("btnMute");
      this.volSlider = document.getElementById("volumeSlider");
      this.timeReadout = document.getElementById("timeReadout");
      this.timeline = document.getElementById("timelineContainer");
      this.progress = document.getElementById("timelineProgress");
      this.speedSelect = document.getElementById("speedSelect");
      this.btnPip = document.getElementById("btnPip");
      this.btnFull = document.getElementById("btnFullscreen");
      this.toast = document.getElementById("playerToast");

      this.voiceTabsWrap = document.getElementById("voiceTabsList");
      this.topQualityTabsWrap = document.getElementById("topQualityTabsList");
      this.inlineQualityWrap = document.getElementById("inlineQualitySwitch");

      this.seriesWrap = document.getElementById("seriesControlsWrap");
      this.seasonTabsList = document.getElementById("seasonTabsList");
      this.episodeTabsList = document.getElementById("episodeTabsList");

      this.statusVoice = document.getElementById("statusVoiceText");
      this.statusRes = document.getElementById("statusResText");
      this.customFileInput = document.getElementById("customVideoInput");
      this.btnAttachFile = document.getElementById("btnAttachCustomVideo");

      this.currentItem = null;
      this.currentVoiceId = "ru-kubik";
      this.currentQuality = "480p";
      this.currentSeason = 1;
      this.currentEpisode = 1;

      this.customBlobs = {};
      this.toastTimer = null;
      this.uiIdleTimer = null;
      this.lastMousePos = { x: -1, y: -1 };
      this.sound = new CinemaSoundEngine();
      this.video.volume = 0.7;
      this.video.muted = false;

      this.bindEvents();
    }

    bindEvents() {
      const togglePlay = () => {
        if (this.video.paused) {
          this.video.play().catch(() => {});
        } else {
          this.video.pause();
        }
      };

      this.bigPlay.addEventListener("click", togglePlay);
      this.btnPlay.addEventListener("click", togglePlay);
      this.video.addEventListener("click", togglePlay);
      this.video.addEventListener("dblclick", () => this.toggleFullscreen());

      this.video.addEventListener("play", () => {
        this.bigPlay.classList.add("hidden");
        this.btnPlay.textContent = "❚❚";
        if (!this.hasCustomVideoActive() && !this.videoHasNativeAudio()) {
          this.sound.start();
        } else {
          this.sound.stop();
        }
        this.scheduleHideUI();
      });

      this.video.addEventListener("pause", () => {
        this.bigPlay.classList.remove("hidden");
        this.btnPlay.textContent = "▶";
        this.sound.stop();
        this.wakeUI(false);
      });

      this.video.addEventListener("ended", () => {
        this.sound.stop();
        this.bigPlay.classList.remove("hidden");
        this.btnPlay.textContent = "↻";
        this.wakeUI(false);
      });

      this.video.addEventListener("timeupdate", () => this.updateTimelineUI());
      this.video.addEventListener("loadedmetadata", () => {
        this.updateTimelineUI();
        this.updateStreamDiagnostics();
      });

      this.btnRew.addEventListener("click", () => {
        this.video.currentTime = Math.max(0, this.video.currentTime - 5);
      });

      this.btnFwd.addEventListener("click", () => {
        const dur = this.video.duration || 0;
        this.video.currentTime = Math.min(dur, this.video.currentTime + 5);
      });

      this.timeline.addEventListener("click", (e) => {
        const rect = this.timeline.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        if (this.video.duration) {
          this.video.currentTime = ratio * this.video.duration;
        }
      });

      this.volSlider.addEventListener("input", () => {
        const val = parseFloat(this.volSlider.value);
        this.video.volume = val;
        this.video.muted = val === 0;
        this.sound.setVolume(val, this.video.muted);
        this.updateVolumeIcon();
      });

      this.btnMute.addEventListener("click", () => {
        this.video.muted = !this.video.muted;
        this.sound.setVolume(this.video.volume, this.video.muted);
        this.updateVolumeIcon();
      });

      this.speedSelect.addEventListener("change", () => {
        this.video.playbackRate = parseFloat(this.speedSelect.value) || 1;
        this.showToast(`Швидкість: ${this.video.playbackRate}x`);
      });

      this.btnPip.addEventListener("click", async () => {
        try {
          if (document.pictureInPictureElement) {
            await document.exitPictureInPicture();
          } else if (document.pictureInPictureEnabled && this.video.requestPictureInPicture) {
            await this.video.requestPictureInPicture();
          }
        } catch (_) {}
      });

      this.btnFull.addEventListener("click", () => this.toggleFullscreen());

      this.stage.addEventListener("mousemove", (e) => {
        if (e.clientX === this.lastMousePos.x && e.clientY === this.lastMousePos.y) return;
        this.lastMousePos = { x: e.clientX, y: e.clientY };
        this.wakeUI(true);
      });

      this.stage.addEventListener("mousedown", () => this.wakeUI(true));
      this.stage.addEventListener("touchstart", () => this.wakeUI(true), { passive: true });

      this.stage.addEventListener("mouseleave", () => {
        if (!this.video.paused) {
          clearTimeout(this.uiIdleTimer);
          this.stage.classList.add("ui-idle");
        }
      });

      document.addEventListener("fullscreenchange", () => {
        const isFs = Boolean(document.fullscreenElement);
        this.btnFull.textContent = isFs ? "🗗" : "⛶";
        this.btnFull.title = isFs ? "Вийти з повного екрана (Esc / F)" : "На весь екран (F)";
        if (isFs && !this.video.paused) {
          this.scheduleHideUI(1400);
        } else {
          this.wakeUI(!this.video.paused);
        }
      });

      this.btnAttachFile.addEventListener("click", () => {
        this.customFileInput.click();
      });

      this.customFileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file || !this.currentItem) return;
        const key = this.getStreamSlotKey();
        if (this.customBlobs[key]) {
          URL.revokeObjectURL(this.customBlobs[key]);
        }
        this.customBlobs[key] = URL.createObjectURL(file);
        this.sound.stop();
        this.switchStream({ preserveTime: false, autoPlay: true });
        this.showToast(`Підключено файл: ${file.name} (${this.currentQuality})`);
        this.customFileInput.value = "";
      });

      document.addEventListener("keydown", (e) => {
        const watchActive = document.getElementById("watchSection").classList.contains("active");
        if (!watchActive) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        if (e.code === "Space") {
          e.preventDefault();
          togglePlay();
        } else if (e.code === "ArrowRight") {
          this.video.currentTime = Math.min(this.video.duration || 0, this.video.currentTime + 5);
        } else if (e.code === "ArrowLeft") {
          this.video.currentTime = Math.max(0, this.video.currentTime - 5);
        } else if (e.code === "KeyF") {
          this.toggleFullscreen();
        } else if (e.code === "KeyM") {
          this.btnMute.click();
        }
      });
    }

    getStreamSlotKey() {
      if (!this.currentItem) return "";
      return `${this.currentItem.id}__${this.currentVoiceId}__${this.currentQuality}`;
    }

    hasCustomVideoActive() {
      return Boolean(this.customBlobs[this.getStreamSlotKey()]);
    }

    videoHasNativeAudio() {
      const v = this.video;
      if (!v) return false;
      if (typeof v.mozHasAudio === "boolean") return v.mozHasAudio;
      if (v.audioTracks && v.audioTracks.length > 0) return true;
      if (typeof v.webkitAudioDecodedByteCount === "number" && v.webkitAudioDecodedByteCount > 0) {
        return true;
      }
      return /\.mp4(\?|$)/i.test(v.currentSrc || v.src || "");
    }

    loadItem(item) {
      this.stop();
      this.currentItem = item;

      const hasFullMp4 = (v) =>
        v && v.streams && Object.values(v.streams).some((u) => /\.mp4(\?|$)/i.test(u));

      const savedVoice = localStorage.getItem("rezkago_pref_voice");
      const savedVoiceObj = item.voiceovers.find((v) => v.id === savedVoice);
      const mp4VoiceObj = item.voiceovers.find((v) => hasFullMp4(v));

      if (savedVoiceObj && (hasFullMp4(savedVoiceObj) || !mp4VoiceObj)) {
        this.currentVoiceId = savedVoiceObj.id;
      } else if (mp4VoiceObj) {
        this.currentVoiceId = mp4VoiceObj.id;
      } else {
        this.currentVoiceId = item.voiceovers[0].id;
      }

      // Безкоштовно доступна якість 480p; 720p заблоковано підпискою «Акаунт+» (99 грн/міс)
      this.currentQuality = "480p";

      this.currentSeason = 1;
      this.currentEpisode = 1;

      this.renderTranslatorAndQualityTabs();
      this.renderSeriesControls();
      this.switchStream({ preserveTime: false, autoPlay: false });
    }

    renderTranslatorAndQualityTabs() {
      const item = this.currentItem;
      if (!item) return;

      this.voiceTabsWrap.innerHTML = "";
      item.voiceovers.forEach((v) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "rezka-tab" + (v.id === this.currentVoiceId ? " active" : "");
        btn.innerHTML = `<span class="lang-pill">${v.lang}</span><span>${v.name}</span>`;
        btn.addEventListener("click", () => {
          if (this.currentVoiceId === v.id) return;
          this.currentVoiceId = v.id;
          localStorage.setItem("rezkago_pref_voice", v.id);
          this.sound.playSwitchChime(v.lang === "UA");
          this.renderTranslatorAndQualityTabs();
          this.switchStream({ preserveTime: true, autoPlay: !this.video.paused });
          this.showToast(`Озвучка: ${v.name} • ${this.currentQuality}`);
        });
        this.voiceTabsWrap.appendChild(btn);
      });

      this.topQualityTabsWrap.innerHTML = "";
      this.inlineQualityWrap.innerHTML = "";

      item.qualities.forEach((q) => {
        const isPlusLocked = q === "720p";
        const topLabel = isPlusLocked ? "👑 720p HD • Акаунт+ (99 грн)" : "480p SD (Безкоштовно)";

        const topBtn = document.createElement("button");
        topBtn.type = "button";
        topBtn.className =
          "rezka-tab quality-tab" +
          (q === this.currentQuality && !isPlusLocked ? " active" : "") +
          (isPlusLocked ? " plus-locked" : "");
        topBtn.textContent = topLabel;
        topBtn.addEventListener("click", () => this.selectQuality(q));
        this.topQualityTabsWrap.appendChild(topBtn);

        const inlineBtn = document.createElement("button");
        inlineBtn.type = "button";
        inlineBtn.className =
          "q-pill-btn" +
          (q === this.currentQuality && !isPlusLocked ? " active" : "") +
          (isPlusLocked ? " plus-locked" : "");
        inlineBtn.textContent = isPlusLocked ? "👑 720p+" : "480p";
        inlineBtn.title = isPlusLocked
          ? "720p HD доступно лише з підпискою «Акаунт+» за 99 грн/міс"
          : "Якість 480p SD (Безкоштовно)";
        inlineBtn.addEventListener("click", () => this.selectQuality(q));
        this.inlineQualityWrap.appendChild(inlineBtn);
      });
    }

    selectQuality(q) {
      if (q === "720p") {
        this.video.pause();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        if (typeof window.openRezkaPlusModal === "function") {
          window.openRezkaPlusModal();
        }
        return;
      }
      if (this.currentQuality === q) return;
      this.currentQuality = q;
      this.renderTranslatorAndQualityTabs();
      this.switchStream({ preserveTime: true, autoPlay: !this.video.paused });
      const activeVoice = this.getActiveVoiceObj();
      this.showToast(`Якість: 480p SD (${activeVoice ? activeVoice.name : ""})`);
    }

    renderSeriesControls() {
      const item = this.currentItem;
      if (!item || item.type !== "series" || !Array.isArray(item.seasons) || !item.seasons.length) {
        this.seriesWrap.classList.remove("visible");
        return;
      }

      this.seriesWrap.classList.add("visible");
      this.seasonTabsList.innerHTML = "";
      this.episodeTabsList.innerHTML = "";

      item.seasons.forEach((s) => {
        const sBtn = document.createElement("button");
        sBtn.type = "button";
        sBtn.className = "rezka-tab" + (s.season === this.currentSeason ? " active" : "");
        sBtn.textContent = s.title;
        sBtn.addEventListener("click", () => {
          if (this.currentSeason === s.season) return;
          this.currentSeason = s.season;
          this.currentEpisode = s.episodes[0] ? s.episodes[0].ep : 1;
          this.renderSeriesControls();
          this.switchStream({ preserveTime: false, autoPlay: true });
          this.showToast(`${s.title}, Серія ${this.currentEpisode}`);
        });
        this.seasonTabsList.appendChild(sBtn);
      });

      const activeSeasonObj = item.seasons.find((s) => s.season === this.currentSeason) || item.seasons[0];
      activeSeasonObj.episodes.forEach((epObj) => {
        const eBtn = document.createElement("button");
        eBtn.type = "button";
        eBtn.className = "rezka-tab" + (epObj.ep === this.currentEpisode ? " active" : "");
        eBtn.textContent = epObj.title;
        eBtn.addEventListener("click", () => {
          if (this.currentEpisode === epObj.ep) return;
          this.currentEpisode = epObj.ep;
          this.renderSeriesControls();
          this.switchStream({ preserveTime: false, autoPlay: true });
          this.showToast(`${activeSeasonObj.title} • ${epObj.title}`);
        });
        this.episodeTabsList.appendChild(eBtn);
      });
    }

    getActiveVoiceObj() {
      if (!this.currentItem) return null;
      return (
        this.currentItem.voiceovers.find((v) => v.id === this.currentVoiceId) ||
        this.currentItem.voiceovers[0]
      );
    }

    switchStream({ preserveTime = true, autoPlay = false } = {}) {
      const item = this.currentItem;
      if (!item) return;

      const voice = this.getActiveVoiceObj();
      if (!voice) return;

      const prevTime = preserveTime ? this.video.currentTime || 0 : 0;
      const prevRate = parseFloat(this.speedSelect.value) || 1;

      const customUrl = this.customBlobs[this.getStreamSlotKey()];
      const streamUrl = customUrl || (voice.streams && voice.streams[this.currentQuality]) || "";

      this.sound.setProfile(item.soundProfile, voice.lang);

      const sameSource = preserveTime && this.activeStreamUrl === streamUrl && this.video.readyState >= 1;
      this.video.style.filter = "none";

      if (sameSource) {
        this.updateStreamDiagnostics();
        if (autoPlay && this.video.paused) {
          this.video.play().catch(() => {});
        }
        return;
      }

      this.activeStreamUrl = streamUrl;
      this.video.pause();
      this.video.poster = item.poster;
      this.video.src = streamUrl;
      this.video.load();

      const onReady = () => {
        this.video.removeEventListener("loadedmetadata", onReady);
        this.video.playbackRate = prevRate;
        if (preserveTime && prevTime > 0 && this.video.duration) {
          this.video.currentTime = Math.min(prevTime, Math.max(0, this.video.duration - 0.25));
        }
        this.updateStreamDiagnostics();
        if (autoPlay) {
          this.video.play().catch(() => {});
        }
      };

      this.video.addEventListener("loadedmetadata", onReady);
      this.updateStreamDiagnostics();
    }

    updateStreamDiagnostics() {
      const voice = this.getActiveVoiceObj();
      if (!voice || !this.currentItem) return;

      let epPrefix = "";
      if (this.currentItem.type === "series") {
        epPrefix = `Сезон ${this.currentSeason}, Серія ${this.currentEpisode} • `;
      }

      this.statusVoice.textContent = `${epPrefix}${voice.studioFull}`;

      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const dimInfo = vw && vh ? `${vw}×${vh}` : "854×480";
      const customBadge = this.hasCustomVideoActive() ? " [Локальний файл]" : "";
      this.statusRes.textContent = `Роздільна здатність: 480P SD (${dimInfo}) • Безкоштовно${customBadge}`;
    }

    updateTimelineUI() {
      const cur = this.video.currentTime || 0;
      const dur = this.video.duration || 0;
      const pct = dur > 0 ? (cur / dur) * 100 : 0;
      this.progress.style.width = `${pct.toFixed(2)}%`;
      const showHours = dur >= 3600;
      this.timeReadout.textContent = `${this.formatTime(cur, showHours)} / ${this.formatTime(dur, showHours)}`;
    }

    updateVolumeIcon() {
      if (this.video.muted || this.video.volume === 0) {
        this.btnMute.textContent = "🔇";
      } else if (this.video.volume < 0.5) {
        this.btnMute.textContent = "🔉";
      } else {
        this.btnMute.textContent = "🔊";
      }
    }

    wakeUI(autoHide = true) {
      this.stage.classList.remove("ui-idle");
      clearTimeout(this.uiIdleTimer);
      if (autoHide && !this.video.paused) {
        this.scheduleHideUI();
      }
    }

    scheduleHideUI(delayMs = 1800) {
      clearTimeout(this.uiIdleTimer);
      if (this.video.paused) return;
      this.uiIdleTimer = setTimeout(() => {
        if (!this.video.paused && document.activeElement !== this.speedSelect) {
          this.stage.classList.add("ui-idle");
        }
      }, delayMs);
    }

    toggleFullscreen() {
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
      if (!document.fullscreenElement) {
        if (this.stage.requestFullscreen) {
          this.stage.requestFullscreen().catch(() => {});
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }

    showToast(msg) {
      this.toast.textContent = msg;
      this.toast.classList.add("visible");
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.toast.classList.remove("visible");
      }, 2100);
    }

    stop() {
      this.video.pause();
      this.sound.stop();
    }

    formatTime(sec, forceHours = false) {
      if (!isFinite(sec) || sec < 0) return forceHours ? "00:00:00" : "00:00";
      const total = Math.floor(sec);
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      if (forceHours || h > 0) {
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      }
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
  }

  window.RezkaPlayer = RezkaPlayer;
})();
