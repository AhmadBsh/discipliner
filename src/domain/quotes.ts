import type { PrayerKey } from './types';

/** Shown in Arabic only, without translation or source, as the person asked. Sources kept here for reference. */
export const QUOTES: { ar: string; source: string }[] = [
  { ar: 'أول ما يحاسب به العبد يوم القيامة الصلاة، فإن صلحت صلح سائر عمله، وإن فسدت فسد سائر عمله', source: 'al-Tabarani, Sahih al-Jami 2573' },
  { ar: 'أحب الأعمال إلى الله: الصلاة على وقتها', source: 'Bukhari 527, Muslim 85' },
  { ar: 'أرأيتم لو أن نهرًا بباب أحدكم يغتسل منه كل يوم خمس مرات، هل يبقى من درنه شيء؟ فذلك مثل الصلوات الخمس، يمحو الله بهن الخطايا', source: 'Bukhari 528, Muslim 667' },
  { ar: 'من صلى البردين دخل الجنة', source: 'Bukhari 574, Muslim 635' },
  { ar: 'من صلى الصبح فهو في ذمة الله', source: 'Muslim 657' },
  { ar: 'ركعتا الفجر خير من الدنيا وما فيها', source: 'Muslim 725' },
  { ar: 'الصلوات الخمس، والجمعة إلى الجمعة، ورمضان إلى رمضان، مكفرات ما بينهن إذا اجتنبت الكبائر', source: 'Muslim 233' },
  { ar: 'أقرب ما يكون العبد من ربه وهو ساجد، فأكثروا الدعاء', source: 'Muslim 482' },
  { ar: 'وجُعلت قرة عيني في الصلاة', source: "al-Nasa'i 3939" },
  { ar: 'أرحنا بها يا بلال', source: 'Abu Dawud 4985' },
  { ar: 'إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ', source: 'Quran 29:45' },
  { ar: 'قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ', source: 'Quran 23:1-2' },
  { ar: 'وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ', source: 'Quran 2:45' },
  { ar: 'حَافِظُوا عَلَى الصَّلَوَاتِ وَالصَّلَاةِ الْوُسْطَىٰ', source: 'Quran 2:238' },
  { ar: 'من حافظ على أربع ركعات قبل الظهر وأربع بعدها حرمه الله على النار', source: 'Abu Dawud 1269, al-Tirmidhi 428' },
  { ar: 'من صلى العشاء في جماعة فكأنما قام نصف الليل، ومن صلى الصبح في جماعة فكأنما صلى الليل كله', source: 'Muslim 656' },
];

/** Quotes matched to each prayer, cycled in order. */
export const QUOTES_BY_PRAYER: Record<PrayerKey, number[]> = {
  fajr: [5, 4, 3, 15],
  dhuhr: [14, 1, 2, 0],
  asr: [3, 13, 6, 7],
  maghrib: [8, 9, 10, 11],
  isha: [15, 12, 7, 0],
};

export function quoteFor(prayer: PrayerKey, counter: number): string {
  const list = QUOTES_BY_PRAYER[prayer];
  return QUOTES[list[((counter % list.length) + list.length) % list.length]].ar;
}
