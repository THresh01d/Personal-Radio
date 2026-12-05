export function pitchPosition(pitch) {
    if (!Number.isFinite(pitch) || pitch <= 0) return null;
    const semitone = 69 + 12 * Math.log2(pitch / 440);
    return Math.max(0, Math.min(1, (semitone - 63) / 21));
}

export function createSpectrumLight() {
    let reference = null;
    return {
        position: .5,
        strength: 0,
        reset() {
            reference = null;
            this.position = .5;
            this.strength = 0;
        },
        update(spectrum, dt, enabled) {
            let weight = 0, moment = 0, peak = 0, upperBody = 0;
            // 从现有 48 个对数分桶取约 250–3500 Hz，并用较高频段排除低鼓泄漏。
            for (let i = 16; i < 38; i++) {
                const level = spectrum?.[i] ?? 0;
                const power = Math.max(0, level - .16) ** 2;
                weight += power;
                moment += i * power;
                peak = Math.max(peak, level);
                if (i >= 20) upperBody += level;
            }
            let target = 0;
            if (weight > .035 && upperBody / 18 > .12) {
                const centroid = moment / weight;
                reference ??= centroid;
                // 慢速参考值消化歌曲本身的偏暗或偏亮，保留歌内频谱走向。
                const offset = (centroid - reference) / 2.4 + (centroid - 25.5) / 11;
                reference += (centroid - reference) * (1 - Math.exp(-dt * .42));
                this.position += (.5 + .34 * Math.tanh(offset) - this.position) * (1 - Math.exp(-dt * 7));
                if (enabled) target = Math.max(0, Math.min(.92, (peak - .20) * 2.6));
            }
            this.strength += (target - this.strength) * (1 - Math.exp(-dt * (target > this.strength ? 9 : 7)));
            if (this.strength < .006) this.strength = 0;
        },
    };
}
