// Les textes des renvois vers la Musique et de la barre musicale (20 déc.
// 2026), dans les sept langues. Module plat, comme briefStrings.js : lu par
// React (MusicUne, MusicLink, MusicRow) et par l'îlot des pages statiques
// (src/music/musicLinks.js), qui n'a pas le contexte i18n.
// test/music-strings.test.mjs garde les sept langues à clés égales.
export const MUSIC_STRINGS = {
  fr: {
    title: 'À écouter', all: 'Toute la musique', today: 'Ce jour-là', week: 'Cette semaine', fresh: 'Nouveauté',
    born: 'Naissance en {y}', died: 'Disparition en {y}', listen: 'Écouter {name}',
    bar: 'Musique', play: 'Reprendre la musique', pause: 'Mettre en pause', next: 'Chanson suivante', prev: 'Chanson précédente',
    close: 'Fermer la musique', open: 'Ouvrir la Musique', tap: 'Appuyez sur ▶ pour reprendre',
  },
  de: {
    title: 'Zum Anhören', all: 'Die ganze Musik', today: 'An diesem Tag', week: 'Diese Woche', fresh: 'Neu',
    born: 'Geboren {y}', died: 'Gestorben {y}', listen: '{name} anhören',
    bar: 'Musik', play: 'Musik fortsetzen', pause: 'Pausieren', next: 'Nächstes Lied', prev: 'Vorheriges Lied',
    close: 'Musik schließen', open: 'Musik öffnen', tap: 'Zum Fortsetzen ▶ antippen',
  },
  it: {
    title: 'Da ascoltare', all: 'Tutta la musica', today: 'Accadde oggi', week: 'Questa settimana', fresh: 'Novità',
    born: 'Nascita nel {y}', died: 'Scomparsa nel {y}', listen: 'Ascolta {name}',
    bar: 'Musica', play: 'Riprendi la musica', pause: 'Metti in pausa', next: 'Brano successivo', prev: 'Brano precedente',
    close: 'Chiudi la musica', open: 'Apri la Musica', tap: 'Tocca ▶ per riprendere',
  },
  en: {
    title: 'Listen', all: 'All the music', today: 'On this day', week: 'This week', fresh: 'New release',
    born: 'Born in {y}', died: 'Died in {y}', listen: 'Listen to {name}',
    bar: 'Music', play: 'Resume the music', pause: 'Pause', next: 'Next song', prev: 'Previous song',
    close: 'Close the music', open: 'Open Music', tap: 'Tap ▶ to resume',
  },
  es: {
    title: 'Para escuchar', all: 'Toda la música', today: 'Tal día como hoy', week: 'Esta semana', fresh: 'Novedad',
    born: 'Nacimiento en {y}', died: 'Fallecimiento en {y}', listen: 'Escuchar a {name}',
    bar: 'Música', play: 'Reanudar la música', pause: 'Pausar', next: 'Canción siguiente', prev: 'Canción anterior',
    close: 'Cerrar la música', open: 'Abrir la Música', tap: 'Toca ▶ para reanudar',
  },
  hy: {
    title: 'Լսելու համար', all: 'Ամբողջ երաժշտությունը', today: 'Այս օրը', week: 'Այս շաբաթ', fresh: 'Նորույթ',
    born: 'Ծնունդ՝ {y}', died: 'Մահ՝ {y}', listen: 'Լսել՝ {name}',
    bar: 'Երաժշտություն', play: 'Շարունակել երաժշտությունը', pause: 'Դադար', next: 'Հաջորդ երգը', prev: 'Նախորդ երգը',
    close: 'Փակել երաժշտությունը', open: 'Բացել Երաժշտությունը', tap: 'Շարունակելու համար սեղմեք ▶',
  },
  ru: {
    title: 'Послушать', all: 'Вся музыка', today: 'В этот день', week: 'На этой неделе', fresh: 'Новинка',
    born: 'Рождение: {y}', died: 'Кончина: {y}', listen: 'Слушать: {name}',
    bar: 'Музыка', play: 'Продолжить музыку', pause: 'Пауза', next: 'Следующая песня', prev: 'Предыдущая песня',
    close: 'Закрыть музыку', open: 'Открыть Музыку', tap: 'Нажмите ▶, чтобы продолжить',
  },
}
export const musicStrings = (lang) => MUSIC_STRINGS[lang] ?? MUSIC_STRINGS.fr
