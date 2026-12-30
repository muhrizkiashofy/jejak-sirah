"use strict";
window.Sirah = window.Sirah || {};
      /* =====================================================================
         3. WEB AUDIO API: MAQAM HIJAZ & CONTEXTUAL AMBIENCE (100% OFFLINE)
         ===================================================================== */
      const AudioEngine = (function () {
        let ctx = null, master = null, musicGain = null, sfxGain = null;
        let seaGain = null, windGain = null, fireGain = null, started = false;
        const HIJAZ = [146.83, 155.56, 185.00, 196.00, 220.00, 233.08, 277.18, 293.66, 311.13, 369.99, 392.00, 440.00];
        const PHRASES = [[0,2,3,4,3,2,1,0],[4,5,6,7,6,4,3,2],[0,1,2,4,3,2,0]];
        let pIdx = 0, nIdx = 0;

        function makeNoise(sec) {
          const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
          const d = buf.getChannelData(0);
          let b0 = 0;
          for (let i = 0; i < d.length; i++) { b0 = 0.96 * b0 + (Math.random() * 2 - 1) * 0.04; d[i] = b0 * 2.1; }
          return buf;
        }

        function init() {
          if (started) { try { if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {}); } catch (e) {} return; }
          try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            master = ctx.createGain(); master.gain.value = 0.0001; master.connect(ctx.destination);
            musicGain = ctx.createGain(); musicGain.gain.value = state.musicOn ? 0.48 : 0.0;
            sfxGain = ctx.createGain(); sfxGain.gain.value = state.sfxOn ? 0.72 : 0.0;
            sfxGain.connect(master);

            // Delay echo gurun tipis
            const dL = ctx.createDelay(1.0); dL.delayTime.value = 0.32;
            const fb = ctx.createGain(); fb.gain.value = 0.22;
            const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100;
            musicGain.connect(master); musicGain.connect(lp); lp.connect(dL); dL.connect(fb); fb.connect(dL);
            const wet = ctx.createGain(); wet.gain.value = 0.18; dL.connect(wet); wet.connect(master);

            // Ambience beds
            const nb = makeNoise(2.5);
            const sea = ctx.createBufferSource(); sea.buffer = nb; sea.loop = true;
            const seaF = ctx.createBiquadFilter(); seaF.type = "lowpass"; seaF.frequency.value = 320;
            seaGain = ctx.createGain(); seaGain.gain.value = 0;
            sea.connect(seaF); seaF.connect(seaGain); seaGain.connect(sfxGain); sea.start();

            const wnd = ctx.createBufferSource(); wnd.buffer = nb; wnd.loop = true;
            const wndF = ctx.createBiquadFilter(); wndF.type = "bandpass"; wndF.frequency.value = 420; wndF.Q.value = 1.5;
            windGain = ctx.createGain(); windGain.gain.value = 0.025;
            wnd.connect(wndF); wndF.connect(windGain); windGain.connect(sfxGain); wnd.start();

            const fir = ctx.createBufferSource(); fir.buffer = nb; fir.loop = true;
            const firF = ctx.createBiquadFilter(); firF.type = "highpass"; firF.frequency.value = 1750;
            fireGain = ctx.createGain(); fireGain.gain.value = 0;
            fir.connect(firF); firF.connect(fireGain); fireGain.connect(sfxGain); fir.start();

            // Drone tanbur hangat
            const df = ctx.createBiquadFilter(); df.type = "lowpass"; df.frequency.value = 290;
            const dg = ctx.createGain(); dg.gain.value = 0.06;
            [73.42, 110.0, 146.83].forEach((hz, i) => {
              const o = ctx.createOscillator(); o.type = i === 1 ? "triangle" : "sine"; o.frequency.value = hz; o.connect(df); o.start();
            });
            df.connect(dg); dg.connect(musicGain);

            scheduleOud();
            scheduleNey();
            scheduleDaf();
            master.gain.exponentialRampToValueAtTime(0.84, ctx.currentTime + 1.8);
            started = true;
          } catch (e) {}
        }

        function scheduleOud() {
          if (ctx && state.musicOn) {
            try {
              const p = PHRASES[pIdx];
              const freq = HIJAZ[p[nIdx]];
              const t = ctx.currentTime;
              const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(freq, t);
              const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
              lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(340, t + 1.2);
              const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
              g.gain.exponentialRampToValueAtTime(0.095, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
              o.connect(lp); lp.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 2.0);
              nIdx++;
              if (nIdx >= p.length) { nIdx = 0; pIdx = (pIdx + 1) % PHRASES.length; }
            } catch (e) {}
          }
          setTimeout(scheduleOud, nIdx === 0 ? 2800 : 1050 + Math.random() * 280);
        }
        function scheduleNey() {
          if (ctx && state.musicOn) {
            try {
              const freq = HIJAZ[[6, 7, 9, 11][Math.floor(Math.random() * 4)]];
              const t = ctx.currentTime;
              const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(freq, t);
              const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
              g.gain.exponentialRampToValueAtTime(0.045, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.1);
              o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 3.2);
            } catch (e) {}
          }
          setTimeout(scheduleNey, 11000 + Math.random() * 6000);
        }
        function scheduleDaf() {
          if (ctx && state.musicOn) {
            try {
              const t = ctx.currentTime;
              const o = ctx.createOscillator(); o.type = "sine";
              o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.16);
              const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
              g.gain.exponentialRampToValueAtTime(0.048, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
              o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.25);
            } catch (e) {}
          }
          setTimeout(scheduleDaf, 1850);
        }
        function sfx(freq, dur, type, vol, delay) {
          if (!ctx || !state.sfxOn) return;
          try {
            const t = ctx.currentTime + (delay || 0);
            const o = ctx.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
            const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.055, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + 0.02);
          } catch (e) {}
        }

        return {
          unlock: init,
          setMusic(on) { state.musicOn = on; if (musicGain && ctx) musicGain.gain.setTargetAtTime(on ? 0.48 : 0, ctx.currentTime, 0.2); },
          setSfx(on) { state.sfxOn = on; if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(on ? 0.72 : 0, ctx.currentTime, 0.12); },
          updateAmbience(px, py, pz, timeIdx) {
            if (!ctx || !started) return;
            try {
              const dSea = Math.max(0, seaDist(px, pz));
              seaGain.gain.setTargetAtTime(clamp(1 - dSea / 34, 0, 1) * 0.18, ctx.currentTime, 0.35);
              windGain.gain.setTargetAtTime(clamp((py - 1.5) / 10, 0, 1) * 0.12 + 0.025, ctx.currentTime, 0.35);
              fireGain.gain.setTargetAtTime(timeIdx >= 2 ? 0.035 : 0, ctx.currentTime, 0.35);
            } catch (e) {}
          },
          suspend() { try { if (ctx && ctx.state === "running") ctx.suspend().catch(() => {}); } catch (e) {} },
          resume() { try { if (ctx && ctx.state === "suspended" && state.mode !== "start") ctx.resume().catch(() => {}); } catch (e) {} },
          step(mounted) {
            if (!ctx || !state.sfxOn) return;
            try {
              if (!this.grain) {
                this.grain = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
                const d = this.grain.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.35);
              }
              const burst = (type, freq, vol, dur, delay) => {
                const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
                src.buffer = this.grain; f.type = type; f.frequency.value = freq * (0.85 + Math.random() * 0.3); f.Q.value = 0.7;
                g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                src.connect(f); f.connect(g); g.connect(sfxGain); src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.02);
              };
              if (mounted) { burst("lowpass", 260, 0.42, 0.16, 0); burst("bandpass", 900, 0.07, 0.20, 0.03); }  /* telapak unta: berat, empuk */
              else { burst("bandpass", 1500, 0.13, 0.09, 0); burst("bandpass", 2600, 0.07, 0.11, 0.055); }      /* tumit lalu ujung kaki */
            } catch (e) {}
          },
          tap() { sfx(520, 0.065, "sine", 0.028, 0); },
          scroll() { sfx(587.3, 0.16, "sine", 0.06, 0); sfx(880, 0.30, "triangle", 0.05, 0.08); },
          stamp() { sfx(293.66, 0.20, "triangle", 0.065, 0); sfx(369.99, 0.22, "sine", 0.06, 0.10); sfx(440, 0.32, "sine", 0.065, 0.20); }
        };
      })();

      document.addEventListener("visibilitychange", () => { if (document.hidden) AudioEngine.suspend(); else AudioEngine.resume(); });

