// Simple two-language support. English text is the key; Kiswahili is looked up from the table below.
// Text without an entry (batch names, notes, medicine names you typed) is shown as written.
// This file has no browser or React code, so the daily reminder function can use it too.
export type Lang = 'en' | 'sw'

const SW: Record<string, string> = {
  // navigation
  'Home': 'Nyumbani', 'Feed': 'Chakula', 'Flock': 'Kuku', 'Health': 'Afya', 'Money': 'Fedha', 'More': 'Zaidi',
  'This batch': 'Kundi hili', 'Compare': 'Linganisha', 'Deaths': 'Vifo', 'Weight': 'Uzito', 'Vaccines': 'Chanjo',
  'Medicines': 'Dawa', 'Butchery': 'Bucha', 'Sales': 'Mauzo', 'Costs': 'Gharama',
  'Choose batch': 'Chagua kundi', 'No batch yet': 'Hakuna kundi bado', '+ Batch': '+ Kundi',
  'You are offline. New entries are saved on this phone and uploaded when you reconnect.': 'Huna mtandao. Rekodi mpya zinahifadhiwa kwenye simu hii na zitatumwa mtandao ukirudi.',
  'Waiting to upload: {n}.': 'Zinazosubiri kutumwa: {n}.',
  // accounts
  'Create account': 'Fungua akaunti', 'Email or phone number': 'Barua pepe au namba ya simu', 'Password': 'Nenosiri',
  'At least 8 characters': 'Angalau herufi 8', 'Invitation code': 'Msimbo wa mwaliko',
  'Sign in with your email or phone number and password.': 'Ingia kwa barua pepe au namba ya simu na nenosiri lako.',
  'Create your own account. Your records stay private to you.': 'Fungua akaunti yako mwenyewe. Rekodi zako zinabaki za faragha kwako.',
  'Wrong email, phone or password.': 'Barua pepe, simu au nenosiri si sahihi.',
  'Too many tries. Wait 15 minutes and try again.': 'Majaribio mengi mno. Subiri dakika 15 ujaribu tena.',
  'Enter a valid email or phone number.': 'Andika barua pepe au namba ya simu sahihi.',
  'Password must be at least 8 characters.': 'Nenosiri lazima liwe na angalau herufi 8.',
  'That email or phone number already has an account. Sign in instead.': 'Barua pepe au simu hiyo ina akaunti tayari. Ingia badala yake.',
  'Wrong invitation code.': 'Msimbo wa mwaliko si sahihi.', 'Wrong current password.': 'Nenosiri la sasa si sahihi.',
  'Batch not found.': 'Kundi halijapatikana.', 'Unknown record type.': 'Aina ya rekodi haijulikani.', 'Entry not found.': 'Rekodi haijapatikana.', 'Not allowed.': 'Hairuhusiwi.', 'Account not found.': 'Akaunti haijapatikana.',
  'Change password': 'Badilisha nenosiri', 'Current password': 'Nenosiri la sasa', 'New password': 'Nenosiri jipya',
  'Changing it signs you out on other phones.': 'Kulibadilisha kunakutoa kwenye simu nyingine.', 'Password changed': 'Nenosiri limebadilishwa',
  'You have {n} entries waiting to upload. Signing out deletes them. Sign out anyway?': 'Una rekodi {n} zinazosubiri kutumwa. Kutoka kutazifuta. Toka hata hivyo?',
  'Accounts': 'Akaunti', 'Only you can see this list. Use it to help someone who forgot their password.': 'Ni wewe tu unayeona orodha hii. Itumie kumsaidia aliyesahau nenosiri.',
  'Reset password': 'Weka nenosiri jipya', 'Reset the password for {name}?': 'Weka nenosiri jipya la {name}?',
  'Temporary password for {name}: {pw}. Tell them, and ask them to change it from More.': 'Nenosiri la muda la {name}: {pw}. Mwambie, na umwombe alibadilishe kupitia Zaidi.',
  'Joined {date}': 'Alijiunga {date}', '{n} batches': 'makundi {n}',
  // sign in and server messages
  'Broiler farm manager': 'Msimamizi wa shamba la kuku wa nyama',
  'Sign in with your name and the farm access code.': 'Ingia kwa jina lako na msimbo wa shamba.',
  'Your name': 'Jina lako', 'Access code': 'Msimbo wa kuingia', 'Sign in': 'Ingia', 'Sign out': 'Toka',
  'Wrong access code.': 'Msimbo si sahihi.', 'Enter your name.': 'Andika jina lako.',
  'Please sign in again.': 'Tafadhali ingia tena.', 'Enter the number of chicks.': 'Andika idadi ya vifaranga.',
  'No internet connection.': 'Hakuna mtandao.',
  'You need an internet connection to sign in. After that, the app works offline.': 'Unahitaji mtandao ili kuingia. Baada ya hapo, programu inafanya kazi bila mtandao.',
  'Notifications were not allowed.': 'Arifa hazikuruhusiwa.',
  'Phone alerts are not set up on the server yet.': 'Arifa za simu bado hazijawekwa kwenye seva.',
  // batches
  'Batch name': 'Jina la kundi', 'Date chicks arrived': 'Tarehe vifaranga walipofika', 'Number of chicks': 'Idadi ya vifaranga',
  'Price per chick': 'Bei ya kifaranga', 'Feeding programme': 'Mpango wa kulisha', 'Three-phase': 'Hatua tatu', 'Two-phase': 'Hatua mbili',
  'Feed bag size (kg)': 'Ukubwa wa mfuko wa chakula (kg)', 'Add your first batch': 'Ongeza kundi lako la kwanza', 'New batch': 'Kundi jipya',
  'Cancel': 'Ghairi', 'Save batch': 'Hifadhi kundi', 'Batch created': 'Kundi limeundwa', 'Batch updated': 'Kundi limesasishwa',
  'Edit batch details': 'Hariri taarifa za kundi', 'Close': 'Funga', 'Edit': 'Hariri', 'Save changes': 'Hifadhi mabadiliko',
  // alerts
  'Alerts are blocked in your browser settings.': 'Arifa zimezuiwa kwenye mipangilio ya kivinjari chako.',
  'Phone alerts on': 'Arifa za simu zimewashwa', 'Turn off': 'Zima', 'Turn on phone alerts': 'Washa arifa za simu',
  'Vaccination due': 'Chanjo inatakiwa', 'Due tomorrow': 'Inatakiwa kesho',
  // vaccinations
  'Nothing due in the next 3 days.': 'Hakuna kinachotakiwa katika siku 3 zijazo.', 'Given {date}': 'Ilitolewa {date}',
  '{n} day overdue': 'Imechelewa siku {n}', '{n} days overdue': 'Imechelewa siku {n}', 'Due today': 'Inatakiwa leo',
  'Due in {n} day': 'Inatakiwa baada ya siku {n}', 'Due in {n} days': 'Inatakiwa baada ya siku {n}', 'In {n} days': 'Baada ya siku {n}',
  'Marked as given': 'Imewekwa kuwa imetolewa', 'Day {day}, {status}': 'Siku ya {day}, {status}', 'Done': 'Imekamilika', 'Mark given': 'Weka imetolewa',
  'Vaccinations due': 'Chanjo zinazotakiwa', 'See full schedule': 'Angalia ratiba kamili', 'Vaccination schedule': 'Ratiba ya chanjo',
  'A common broiler programme. Confirm the doses and dates with your vet or vaccine supplier.': 'Ratiba ya kawaida ya kuku wa nyama. Thibitisha dozi na tarehe na daktari wa mifugo au muuzaji wa chanjo.',
  'Newcastle + IB (HB1 / Lasota)': 'Newcastle + IB (HB1 / Lasota)', 'Gumboro (IBD) first dose': 'Gumboro (IBD) dozi ya kwanza',
  'Gumboro (IBD) booster': 'Gumboro (IBD) dozi ya nyongeza', 'Newcastle (Lasota) booster': 'Newcastle (Lasota) dozi ya nyongeza',
  // home
  'On the farm': 'Shambani', 'of {n} chicks': 'kati ya vifaranga {n}', 'At butchery': 'Bucha', '{n} slaughtered': '{n} wamechinjwa',
  '{p}% of chicks': '{p}% ya vifaranga', 'Average weight': 'Uzito wa wastani', 'none yet': 'bado', 'from latest weighing': 'kutoka kupima kwa mwisho',
  'Feed conversion': 'Matumizi ya chakula (FCR)', 'feed per kg gained, lower is better': 'chakula kwa kila kg iliyoongezeka, chini ni bora',
  'Feed used': 'Chakula kilichotumika', '{n} bags': 'mifuko {n}', 'Total cost': 'Gharama jumla', '{amt} per bird': '{amt} kwa kuku',
  'Money in': 'Pesa zilizoingia', '{n} birds sold': 'kuku {n} wameuzwa', 'Average per bird': 'Wastani kwa kuku',
  'money in / birds sold': 'pesa zilizoingia / kuku waliouzwa', 'Profit': 'Faida', 'Loss': 'Hasara', 'sales minus costs': 'mauzo ukitoa gharama',
  'Day {n}, started {date}, {p}-phase feeding': 'Siku ya {n}, ilianza {date}, kulisha kwa hatua {p}',
  'Deaths are above 5% of chicks. Check brooding temperature, water and ventilation, and talk to a vet.': 'Vifo vimezidi 5% ya vifaranga. Angalia joto la kuatamia, maji na hewa, na uongee na daktari wa mifugo.',
  'Where the money went': 'Pesa zilikoenda', 'Chicks': 'Vifaranga', 'Medicine': 'Dawa', 'Other': 'Nyinginezo',
  // offline status
  'Offline mode': 'Hali ya bila mtandao', 'Checking...': 'Inakagua...', 'Ready for offline use': 'Tayari kutumika bila mtandao',
  'Offline mode is not available in this browser.': 'Hali ya bila mtandao haipatikani kwenye kivinjari hiki.',
  'Not ready yet. Stay connected, tap the button, then close and reopen the app.': 'Bado haijawa tayari. Kaa kwenye mtandao, bonyeza kitufe, kisha ifunge programu na uifungue tena.',
  'Prepare for offline use': 'Andaa kutumika bila mtandao',
  // harvest window and closing
  'closed': 'imefungwa', 'Harvest window': 'Wakati wa kuvuna', 'Close this batch': 'Funga kundi hili', 'Close batch': 'Funga kundi',
  'Reopen batch': 'Fungua tena kundi', 'Batch closed': 'Kundi limefungwa', 'Batch reopened': 'Kundi limefunguliwa tena',
  'Closed on {date}': 'Lilifungwa tarehe {date}', 'Closed on {date} after {n} days': 'Lilifungwa tarehe {date} baada ya siku {n}',
  'Final results': 'Matokeo ya mwisho', 'Date closed': 'Tarehe ya kufunga', 'Confirm and close': 'Thibitisha na ufunge',
  'This batch is closed. Reopen it to add or change records.': 'Kundi hili limefungwa. Lifungue tena ili kuongeza au kubadilisha rekodi.',
  'This batch is closed.': 'Kundi hili limefungwa.', 'Reopen this batch?': 'Fungua tena kundi hili?', 'Not given': 'Haikutolewa',
  'All birds are sold. Close this batch to lock the final results.': 'Kuku wote wameuzwa. Funga kundi hili ili kuhifadhi matokeo ya mwisho.',
  'Closing locks the records so the final results cannot change by accident. You can reopen the batch later.': 'Kufunga kunafunga rekodi ili matokeo ya mwisho yasibadilike kwa bahati mbaya. Unaweza kufungua kundi tena baadaye.',
  'Still on the farm: {n} birds. Still at the butchery: {m} birds.': 'Bado shambani: kuku {n}. Bado bucha: kuku {m}.',
  'Day {n}. Birds can be sold from day 28, in {m} days.': 'Siku ya {n}. Kuku wanaweza kuuzwa kuanzia siku ya 28, baada ya siku {m}.',
  'Day {n}. Ready to sell. Aim to finish by day 42, {m} days left.': 'Siku ya {n}. Tayari kuuzwa. Lenga kumaliza kufikia siku ya 42, zimebaki siku {m}.',
  'Day {n}. Past the day-42 target. Feed per kg gained usually gets worse now, so sell and close this batch soon.': 'Siku ya {n}. Umepita lengo la siku ya 42. Chakula kwa kila kg inayoongezeka huwa mbaya zaidi sasa, kwa hivyo uza na ufunge kundi hili hivi karibuni.',
  'Closed on': 'Lilifungwa tarehe', 'still open': 'bado liko wazi',
  // charts and comparison
  'Day {n}': 'Siku ya {n}', 'Average weight by day compared with a typical growth guide': 'Uzito wa wastani kwa siku ukilinganishwa na mwongozo wa kawaida wa ukuaji',
  'Typical guide, check your breed chart': 'Mwongozo wa kawaida, angalia chati ya aina yako', 'Growth': 'Ukuaji', 'Your birds (kg)': 'Kuku wako (kg)',
  'Weigh about 20 birds once a week and enter the average. Days are along the bottom.': 'Pima takriban kuku 20 mara moja kwa wiki na uweke wastani. Siku ziko chini ya chati.',
  'Growth by batch': 'Ukuaji kwa kundi', 'Cost per bird': 'Gharama kwa kuku', 'Deaths %': 'Vifo %', 'Money per bird': 'Pesa kwa kuku',
  'Comparing batches needs an internet connection.': 'Kulinganisha makundi kunahitaji mtandao.', 'Loading...': 'Inapakia...',
  'Add a second batch to compare results.': 'Ongeza kundi la pili ili kulinganisha matokeo.', 'Compare batches': 'Linganisha makundi',
  'Pick a measure': 'Chagua kipimo', 'Lower is better.': 'Chini ni bora.', 'Higher is better.': 'Juu ni bora.',
  'The best result is shown in amber.': 'Matokeo bora yanaonyeshwa kwa rangi ya machungwa.', 'All results': 'Matokeo yote', 'Batch': 'Kundi',
  // butchery tally
  'Butchery tally': 'Hesabu ya bucha', 'Slaughtered': 'Waliochinjwa', 'Sold so far': 'Waliouzwa hadi sasa', 'Still at butchery': 'Bado bucha',
  'Money received': 'Pesa zilizopokelewa', '{a} of {b} slaughtered birds sold': '{a} kati ya kuku {b} waliochinjwa wameuzwa',
  'average {amt} per bird': 'wastani wa {amt} kwa kuku',
  // entries
  'Please fill in: {field}': 'Tafadhali jaza: {field}', 'Only {n} birds are left on the farm.': 'Kuku {n} tu wamebaki shambani.',
  'Only {n} birds are at the butchery. Record the slaughter first.': 'Kuku {n} tu wako bucha. Rekodi kuchinja kwanza.',
  'Only {n} live birds are left on the farm.': 'Kuku hai {n} tu wamebaki shambani.', 'Updated': 'Imesasishwa', 'Saved': 'Imehifadhiwa',
  'Saved on this phone. It will upload when you are back online.': 'Imehifadhiwa kwenye simu hii. Itatumwa ukiwa na mtandao.',
  'Delete this entry?': 'Futa rekodi hii?', 'Deleted': 'Imefutwa', 'Editing an entry': 'Unahariri rekodi', '+ Add': '+ Ongeza',
  'Cancel edit': 'Ghairi kuhariri', 'Saving...': 'Inahifadhi...', 'Save entry': 'Hifadhi rekodi', 'Waiting to upload': 'Inasubiri kutumwa',
  'Nothing recorded yet. Tap + Add to start.': 'Hakuna rekodi bado. Bonyeza + Ongeza kuanza.', 'added by {name}': 'imeongezwa na {name}',
  'Uploaded {n} saved entry': 'Rekodi {n} imetumwa', 'Uploaded {n} saved entries': 'Rekodi {n} zimetumwa', 'Delete': 'Futa',
  // more
  'Signed in as {name}': 'Umeingia kama {name}', 'Language': 'Lugha', 'Vaccination alerts': 'Arifa za chanjo',
  'Get a phone alert each morning when a vaccination is due, even when the app is closed.': 'Pata arifa kwenye simu kila asubuhi chanjo inapotakiwa, hata programu ikiwa imefungwa.',
  'Download {name}': 'Pakua {name}', 'PDF report': 'Ripoti ya PDF', 'Delete this batch and all its records?': 'Futa kundi hili na rekodi zake zote?',
  'Delete this batch': 'Futa kundi hili',
  // form fields
  'Date': 'Tarehe', 'Feed type': 'Aina ya chakula', 'Bags': 'Mifuko', 'Price per bag': 'Bei kwa mfuko', 'Birds died': 'Kuku waliokufa',
  'Cause / note': 'Sababu / maelezo', 'Average weight (kg)': 'Uzito wa wastani (kg)', 'Birds weighed': 'Kuku waliopimwa', 'Note': 'Maelezo',
  'Date given': 'Tarehe iliyotolewa', 'Vaccine': 'Chanjo', 'Cost (optional)': 'Gharama (si lazima)', 'Cost': 'Gharama', 'Category': 'Aina',
  'Amount': 'Kiasi', 'Date slaughtered': 'Tarehe ya kuchinja', 'Birds slaughtered': 'Kuku waliochinjwa', 'Butchery / note': 'Bucha / maelezo',
  'Sold as': 'Waliouzwa kama', 'Birds sold': 'Kuku waliouzwa', 'Buyer / note': 'Mnunuzi / maelezo',
  // record lines
  '{type} feed': 'Chakula cha {type}', '{n} bags at {price}': 'mifuko {n} kwa {price}', '{n} died': '{n} wamekufa', '{n} kg average': 'wastani wa kg {n}',
  '{n} birds weighed': 'kuku {n} wamepimwa', '{n} birds, {kind}': 'kuku {n}, {kind}', 'dressed': 'waliochinjwa', 'live': 'hai',
  'Starter': 'Starter (vifaranga)', 'Grower': 'Grower (wanaokua)', 'Finisher': 'Finisher (wa mwisho)',
  'Water': 'Maji', 'Electricity': 'Umeme', 'Labour': 'Vibarua', 'Litter / bedding': 'Matandiko', 'Fuel / transport': 'Mafuta / usafiri',
  'Heating (charcoal/gas)': 'Kupasha joto (mkaa/gesi)', 'Slaughter / processing': 'Kuchinja / usindikaji', 'Rent / other': 'Kodi / nyinginezo',
  'Dressed (from butchery)': 'Waliochinjwa (kutoka bucha)', 'Live': 'Hai',
  // downloads
  'Broiler batch report: {name}': 'Ripoti ya kundi la kuku wa nyama: {name}', 'Item': 'Kipengele', 'Value': 'Thamani', 'Summary': 'Muhtasari',
  'Recorded by': 'Imerekodiwa na', 'Arrival date': 'Tarehe ya kufika', 'Age (days)': 'Umri (siku)', 'Chicks in': 'Vifaranga walioingia',
  'Total deaths': 'Jumla ya vifo', 'Mortality %': 'Vifo %', 'Birds sold from butchery': 'Kuku waliouzwa kutoka bucha',
  'Birds sold live': 'Kuku waliouzwa wakiwa hai', 'Average money per bird sold': 'Wastani wa pesa kwa kuku aliyeuzwa',
  'Feed bags used': 'Mifuko ya chakula iliyotumika', 'Bag size (kg)': 'Ukubwa wa mfuko (kg)', 'Chick cost': 'Gharama ya vifaranga',
  'Feed cost': 'Gharama ya chakula', 'Medicine and vaccine cost': 'Gharama ya dawa na chanjo', 'Other costs': 'Gharama nyinginezo',
  'Revenue': 'Mapato', 'Profit / loss': 'Faida / hasara', 'Cost per surviving bird': 'Gharama kwa kuku aliyebaki hai',
  'Latest average weight (kg)': 'Uzito wa wastani wa mwisho (kg)', 'Feed conversion ratio': 'Uwiano wa matumizi ya chakula (FCR)',
  'none': 'hakuna', 'needs weight and feed data': 'inahitaji data ya uzito na chakula',
}

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>) {
  let s = lang === 'sw' ? (SW[key] ?? key) : key
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]))
  return s
}

let lang: Lang = 'en'
const listeners = new Set<() => void>()
export const getLang = () => lang
export const subscribeLang = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

export function setLang(l: Lang) {
  lang = l
  try { localStorage.setItem('bfm.lang', l) } catch { /* storage blocked */ }
  if (typeof document !== 'undefined') document.documentElement.lang = l
  listeners.forEach(f => f())
}
/** Call once after the page loads to restore the saved language. */
export function initLang() {
  try {
    const s = localStorage.getItem('bfm.lang')
    if ((s === 'sw' || s === 'en') && s !== lang) setLang(s)
  } catch { /* storage blocked */ }
}
export const tr = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars)
