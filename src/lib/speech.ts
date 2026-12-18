/** Optional pronunciation through the device's own Chinese voice (works offline where installed). */
export function chineseVoice(): SpeechSynthesisVoice | undefined {
    if (typeof speechSynthesis === 'undefined') return undefined;
    return speechSynthesis.getVoices().find(v => /^zh(-|_)?(CN|Hans)?/i.test(v.lang) && !/HK|TW/i.test(v.lang)) || speechSynthesis.getVoices().find(v => v.lang.startsWith('zh'));
}
export function speak(text: string) {
    const voice = chineseVoice();
    if (!voice) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.8;
    speechSynthesis.speak(u);
    return true;
}

/** Regular script first; other styles train recognition across fonts once a character is acquired. */
export const FONTS = [
    { id: 'kai', label: 'Kai (楷体)', stack: '"Kaiti SC", "STKaiti", "KaiTi", "AR PL UKai CN", "Noto Serif CJK SC", serif' },
    { id: 'sans', label: 'Sans (黑体)', stack: '"PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif' },
    { id: 'serif', label: 'Song (宋体)', stack: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif' },
    { id: 'hand', label: 'Handwritten', stack: '"YShi-Written SC", "Kaiti SC", "KaiTi", serif' },
    { id: 'brush', label: 'Brush', stack: '"Ma Shan Zheng", "Kaiti SC", "KaiTi", serif' },
] as const;
export function fontFor(char: string, varied: boolean, seed: number) {
    if (!varied) return FONTS[1];
    let h = seed;
    for (const ch of char) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
    return FONTS[h % FONTS.length];
}
