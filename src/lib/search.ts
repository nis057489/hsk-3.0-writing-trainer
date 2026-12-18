/** Tone- and space-insensitive search text: "Nǐ hǎo" and "ni hao" match. */
export const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ü/g, 'u').replace(/\s+/g, '').trim();
