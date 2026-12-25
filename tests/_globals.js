// Tek fonksiyon çıkarıp new Function ile çalıştıran testlerde her yerde
// kullanılan küçük yardımcılar bulunmaz; burada global yapılırlar. Saf
// olanlar gerçek kaynaktan gelir, dış dünyaya dokunanlar etkisiz sahtelerdir.
const { fn, constant, load } = require('./_extract');
const names = ['escapeHtml', 'jsArg', 'cleanJson', 'bmiOf', 'minHealthyWeight', 'deficitBlock'];
Object.assign(global, load([constant('FREE_TEXT_KEYS'), constant('MIN_SAFE_BMI'), ...names.map(fn)], names));
Object.assign(global, {
  readyForStructuralEdit: async () => true,
  syncSetHistory: () => Promise.resolve(),
  readOutbox: () => [],
  isQueuedLogId: () => false,
  exerciseMediaHtml: () => '',
  // Testler bu haftada çalışır; başka hafta isteyen test kendisi tanımlar.
  curDayOffset: 0,
  thisWeekSetCache: null,
});
