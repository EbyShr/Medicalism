/**
 * MEDICAL STUDY WEBAPP - MODULAR QUIZ REGISTRY (معماری رجیستری بانک سوالات)
 * 
 * Provides a modular, extensible registry for medical quiz banks.
 * New quizzes are registered dynamically when JSON files are provided.
 */

(function () {
  'use strict';

  // Initial registered major quiz modules with their chapters
  const INITIAL_QUIZZES = [
    {
      id: 'ncd',
      title: 'بانک جامع سوالات بیماری‌های غیرواگیر (NCDs)',
      shortTitle: 'بیماری‌های غیرواگیر',
      category: 'بیماری‌های غیرواگیر',
      categoryColor: '#0284c7',
      description: 'مجموعه سوالات تخصصی و تحلیلی بر اساس راهنماهای بالینی، سند ملی افق ۱۴۰۴ و بسته خدمت کشوری Ira-PEN.',
      chapters: [
        {
          id: 'ncd-all',
          title: 'همه مباحث (آزمون جامع بیماری‌های غیرواگیر)',
          shortTitle: 'آزمون جامع غیرواگیر',
          badge: '۲۹۵ سوال',
          totalQuestions: 295,
          estimatedMinutes: 240,
          isAll: true
        },
        {
          id: 'ncd-student-exam-1',
          title: '⭐ بخش اول سوالات تالیفی دانشجویان (تب روماتیسمی، ریزمغذی‌ها و تیروئید نوزادان)',
          shortTitle: 'تالیفی ۱: تب روماتیسمی، ریزمغذی‌ها، تیروئید',
          badge: '⭐ ۳۰ سوال (طرح کلاسی)',
          totalQuestions: 30,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/ncd_student_exam_part1_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_STUDENT_EXAM_PART1_DATA)) ? window.NCD_STUDENT_EXAM_PART1_DATA : [],
          isSpecialExam: true,
          specialTag: '⭐ سوالات تالیف کلاسی (احتمال بالای آزمون)',
          description: 'مجموعه ۳۰ سوال کلیدی طرح‌شده توسط دانشجویان تحویل شده به استاد جهت آزمون؛ شامل اپیدمیولوژی و پاتوژنز تب روماتیسمی، اختلالات تغذیه‌ای و گرسنگی پنهان، و غربالگری کم‌کاری مادرزادی تیروئید.'
        },
        {
          id: 'ncd-student-exam-2',
          title: '⭐ بخش دوم سوالات تالیفی دانشجویان (مبانی غیرواگیر، هرم سلامت و سطوح پیشگیری)',
          shortTitle: 'تالیفی ۲: مبانی، هرم سلامت، سطوح پیشگیری',
          badge: '⭐ ۲۴ سوال (طرح کلاسی)',
          totalQuestions: 24,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_student_exam_part2_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_STUDENT_EXAM_PART2_DATA)) ? window.NCD_STUDENT_EXAM_PART2_DATA : [],
          isSpecialExam: true,
          specialTag: '⭐ سوالات تالیف کلاسی (احتمال بالای آزمون)',
          description: 'مجموعه ۲۴ سوال تحلیلی طرح‌شده توسط دانشجویان؛ شامل ویژگی‌ها و بار بیماری‌های مزمن، مدل‌های سلامت، هرم سلامت فریدن و تفکیک سطوح پیشگیری مقدماتی، ۱، ۲، ۳ و ۴.'
        },
        {
          id: 'ncd-ihd-irapen',
          title: '۱. بیماری‌های ایسکمیک قلب (IHD) و برنامه ملی Ira-PEN',
          shortTitle: 'ایسکمی قلب و Ira-PEN',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_ihd_irapen_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_IHD_IRAPEN_DATA)) ? window.NCD_IHD_IRAPEN_DATA : []
        },
        {
          id: 'ncd-obesity',
          title: '۲. اپیدمیولوژی، ارزیابی بالینی و مدیریت چاقی',
          shortTitle: 'ارزیابی و مدیریت چاقی',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_obesity_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_OBESITY_DATA)) ? window.NCD_OBESITY_DATA : []
        },
        {
          id: 'ncd-cancer',
          title: '۳. اپیدمیولوژی، کنترل و برنامه ملی ثبت سرطان',
          shortTitle: 'کنترل و ثبت سرطان',
          badge: '۱۶ سوال',
          totalQuestions: 16,
          estimatedMinutes: 20,
          fileUrl: './data/quizzes/ncd_cancer_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_CANCER_DATA)) ? window.NCD_CANCER_DATA : []
        },
        {
          id: 'ncd-stroke',
          title: '۴. مدیریت جامع سکته مغزی حاد و برنامه ملی «کد سما»',
          shortTitle: 'سکته مغزی و کد سما',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_stroke_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_STROKE_DATA)) ? window.NCD_STROKE_DATA : []
        },
        {
          id: 'ncd-mental-health',
          title: '۵. اپیدمیولوژی سلامت روان، اختلال افسردگی و پیشگیری از خودکشی',
          shortTitle: 'سلامت روان و خودکشی',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_mental_health_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_MENTAL_HEALTH_DATA)) ? window.NCD_MENTAL_HEALTH_DATA : []
        },
        {
          id: 'ncd-diabetes',
          title: '۶. اپیدمیولوژی دیابت، چارچوب خدمات (NSF) و نقشه تحول نظام سلامت',
          shortTitle: 'دیابت، چارچوب NSF و تحول سلامت',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_diabetes_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_DIABETES_DATA)) ? window.NCD_DIABETES_DATA : []
        },
        {
          id: 'ncd-substance-abuse',
          title: '۷. اپیدمیولوژی، بار بیماری و پیشگیری از اعتیاد و سوءمصرف مواد',
          shortTitle: 'اعتیاد و سوءمصرف مواد',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_substance_abuse_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_SUBSTANCE_ABUSE_DATA)) ? window.NCD_SUBSTANCE_ABUSE_DATA : []
        },
        {
          id: 'ncd-cancer-pathobiology',
          title: '۸. پاتوبیولوژی تومور، غربالگری و نظام جامع ثبت سرطان',
          shortTitle: 'پاتوبیولوژی و ثبت سرطان',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_cancer_pathobiology_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_CANCER_PATHOBIOLOGY_DATA)) ? window.NCD_CANCER_PATHOBIOLOGY_DATA : []
        },
        {
          id: 'ncd-hypertension',
          title: '۹. اپیدمیولوژی، پاتوفیزیولوژی و کنترل پرفشاری خون (Hypertension)',
          shortTitle: 'پرفشاری خون (فشار خون)',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_hypertension_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_HYPERTENSION_DATA)) ? window.NCD_HYPERTENSION_DATA : []
        },
        {
          id: 'ncd-tobacco-control',
          title: '۱۰. اپیدمیولوژی، الگوهای مصرف و کنترل دخانیات (سیگار و قلیان)',
          shortTitle: 'کنترل دخانیات و قلیان',
          badge: '۲۵ سوال',
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/ncd_tobacco_control_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.NCD_TOBACCO_CONTROL_DATA)) ? window.NCD_TOBACCO_CONTROL_DATA : []
        }
      ]
    },
    {
      id: 'surgery',
      title: 'بانک جامع سوالات جراحی جنرال (رفرنس لارنس)',
      shortTitle: 'جراحی جنرال (لارنس)',
      category: 'جراحی جنرال لارنس',
      categoryColor: '#e11d48',
      badge: '458 سوال در 24 مبحث',
      totalQuestions: 458,
      description: 'بانک آزمون و تست‌های تحلیلی جراحی عمومی بر اساس رفرنس معتبر لارنس (Lawrence Essentials of General Surgery)؛ شامل تشریح گزینه‌ها، کالبدشکافی دام‌های تستی و درسنامه جامع بالینی.',
      chapters: [
        {
          id: 'surgery-all',
          title: 'همه مباحث (آزمون جامع جراحی جنرال لارنس)',
          shortTitle: 'آزمون جامع جراحی',
          badge: '458 سوال',
          totalQuestions: 458,
          estimatedMinutes: 458,
          isAll: true
        },
        {
          id: 'surgery-recent-recalls',
          title: 'سوالات اخیر و پرتکرار جراحی (تحلیل کلیدها + درسنامه جامع لارنس)',
          shortTitle: 'سوالات اخیر و پرتکرار جراحی',
          badge: '۱۳۵ سوال (تمرینی و ترتیبی)',
          preserveBadge: true,
          totalQuestions: 135,
          estimatedMinutes: 90,
          practiceOnly: true,
          isSequentialOnly: true,
          fileUrl: './data/quizzes/surgery_recent_recalls_quiz.json',
          dataScript: './data/quizzes/surgery_recent_recalls_data.js?v=20261116',
          globalVar: 'SURGERY_RECENT_RECALLS_DATA',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_RECENT_RECALLS_DATA)) ? window.SURGERY_RECENT_RECALLS_DATA : [],
          description: 'مجموعه ۱۳۵ سوال اخیر و پرتکرار جراحی (۸۰ سوال چندگزینه‌ای و ۵۵ سوال تشریحی کوتاه‌پاسخ) همراه با اصلاح کلیدهای دانشجویی بر اساس متن لارنس و مرور پیوسته ۱ تا ۱۳۵.'
        },
        {
          id: 'surgery-ch10-hernia',
          title: 'فصل ۱۰: فتق‌های جدار شکم و کشاله ران (Abdominal Wall, Including Hernia)',
          shortTitle: 'جدار شکم و فتق‌ها',
          badge: '24 سوال',
          totalQuestions: 24,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_abdominal_wall_and_hernia_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_ABDOMINAL_WALL_AND_HERNIA_DATA)) ? window.SURGERY_ABDOMINAL_WALL_AND_HERNIA_DATA : [],
          description: 'مجموعه ۲۶ سوال تحلیلی فتق‌های اینگوئینال، فمورال، نافی، اشپیگل، ریشتر و عوارض پس از عمل (سروما، ارکیت ایسکمیک، فتق مختنق) بر اساس کتاب لارنس.'
        },
        {
          id: 'surgery-ch15-biliary',
          title: 'فصل ۱۵: کیسه صفرا و مجاری صفراوی (Biliary Tract & Gallbladder)',
          shortTitle: 'کیسه صفرا و مجاری صفراوی',
          badge: '13 سوال',
          totalQuestions: 13,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_biliary_tract_and_gallbladder_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_BILIARY_TRACT_AND_GALLBLADDER_DATA)) ? window.SURGERY_BILIARY_TRACT_AND_GALLBLADDER_DATA : [],
          description: 'مجموعه ۱۹ سوال تحلیلی کولهسیستیت حاد و بدون سنگ، کلانژیت حاد، پانکراتیت صفراوی، کلدوکولیتیازیس، کولهسیستوستومی، اسکن HIDA و سنگ‌های صفراوی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch02-fluids',
          title: 'فصل ۲: آب، الکترولیت و تعادل اسید و باز (Fluid & Electrolyte Management)',
          shortTitle: 'مایعات و الکترولیت‌ها',
          badge: '15 سوال',
          totalQuestions: 15,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_fluid_and_electrolytes_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_FLUID_AND_ELECTROLYTES_DATA)) ? window.SURGERY_FLUID_AND_ELECTROLYTES_DATA : [],
          description: 'مجموعه ۱۷ سوال تحلیلی اختلالات سدیم، پتاسیم، منیزیم، کلسیم، تعادل اسید و باز، مایع‌درمانی و پایش تهویه‌ای بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch19-liver-spleen',
          title: 'فصل ۱۹: کبد و طحال (Liver & Spleen)',
          shortTitle: 'کبد و طحال',
          badge: '17 سوال',
          totalQuestions: 17,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_liver_and_spleen_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_LIVER_AND_SPLEEN_DATA)) ? window.SURGERY_LIVER_AND_SPLEEN_DATA : [],
          description: 'مجموعه ۲۰ سوال تحلیلی کیست هیداتید، آبسه آمیبی و پیوژنیک کبد، واریس مری و پورتال هایپرتنشن، آدنوم کبدی، عوارض اسپلنکتومی، OPSI، آبسه و کیست‌های طحال و آنمی‌های همولیتیک بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch16-pancreas',
          title: 'فصل ۱۶: پانکراس (Pancreas)',
          shortTitle: 'پانکراس',
          badge: '21 سوال',
          totalQuestions: 21,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_pancreas_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_PANCREAS_DATA)) ? window.SURGERY_PANCREAS_DATA : [],
          description: 'مجموعه ۲۹ سوال تحلیلی پانکراتیت حاد و مزمن، نکروز و سودوکیست، سرطان پانکراس، عمل ویپل، تومورهای نورواندوکرین (انسولینوما، گاسترینوما) و معیارهای رانسون بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch01-periop',
          title: 'فصل ۱: مراقبت‌ها و عوارض قبل و بعد از عمل (Perioperative Care)',
          shortTitle: 'مراقبت‌های قبل و بعد از عمل',
          badge: '17 سوال',
          totalQuestions: 17,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_perioperative_care_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_PERIOPERATIVE_CARE_DATA)) ? window.SURGERY_PERIOPERATIVE_CARE_DATA : [],
          description: 'مجموعه ۲۶ سوال تحلیلی ارزیابی آزمایشگاهی قبل از عمل، تنظیم داروها (کورتون، دیابت، دیورتیک‌ها)، عوارض ریوی و آتلکتازی، نارسایی حاد کلیه (AKI)، کاتترهای ورید مرکزی (CVC)، فیستول تراکئواینومینیت و جراحی در بارداری بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch04-shock',
          title: 'فصل ۴: شوک، ارزیابی همودینامیک و احیا (Shock & Resuscitation)',
          shortTitle: 'شوک و احیا',
          badge: '20 سوال',
          totalQuestions: 20,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_shock_and_resuscitation_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SHOCK_AND_RESUSCITATION_DATA)) ? window.SURGERY_SHOCK_AND_RESUSCITATION_DATA : [],
          description: 'مجموعه ۲۱ سوال تحلیلی شوک هیپوولمیک و کلاس‌های خونریزی، شوک سپتیک و بحران آدرنال، وازوپرسورها و اینوتروپ‌ها، شوک کاردیوژنیک و نوروژنیک، پایش همودینامیک، پاکسازی لاکتات و ارزیابی پاسخ به مایع بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch12-stomach',
          title: 'فصل ۱۲: معده و دوازدهه (Stomach & Duodenum)',
          shortTitle: 'معده و دوازدهه',
          badge: '29 سوال',
          totalQuestions: 29,
          estimatedMinutes: 45,
          fileUrl: './data/quizzes/surgery_stomach_and_duodenum_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_STOMACH_AND_DUODENUM_DATA)) ? window.SURGERY_STOMACH_AND_DUODENUM_DATA : [],
          description: 'مجموعه ۴۱ سوال تحلیلی آناتومی و خونرسانی معده، بیماری اولسر پپتیک و عوارض (خونریزی، پرفوراسیون، تنگی پیلور)، آدنوکارسینوم معده و مرحله‌بندی، تومورهای GIST و ایماتینیب، لنفوم‌های معده (MALT و DLBCL)، سندرم‌های دامپینگ و عوارض پس از گاسترکتومی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch05-wound-trauma',
          title: 'فصل ۵: ترمیم زخم، پیوند پوست و تروما (Wound Healing & Trauma)',
          shortTitle: 'ترمیم زخم و تروما',
          badge: '22 سوال',
          totalQuestions: 22,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_wound_healing_and_trauma_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_WOUND_HEALING_AND_TRAUMA_DATA)) ? window.SURGERY_WOUND_HEALING_AND_TRAUMA_DATA : [],
          description: 'مجموعه ۲۳ سوال تحلیلی فازهای التیام زخم، استحکام کششی، پیوند پوست (Imbibition و گرافت‌های STSG/FTSG)، کلوئید و اسکار هایپرتروفیک، ترومای نافذ و بلانت گردن، توراکس، شکم، تامپوناد قلبی، ترومای آئورت و فاشیوتومی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch24-vascular-oncology',
          title: 'فصل ۲۴: بیماری‌های عروق و انکولوژی جراحی (Vascular Disease & Surgical Oncology)',
          shortTitle: 'بیماری‌های عروق و انکولوژی',
          badge: '17 سوال',
          totalQuestions: 17,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_vascular_and_oncology_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_VASCULAR_AND_ONCOLOGY_DATA)) ? window.SURGERY_VASCULAR_AND_ONCOLOGY_DATA : [],
          description: 'مجموعه ۱۷ سوال تحلیلی سارکوم‌های بافت نرم و اصول بیوپسی، کوآرکتاسیون آئورت، ایسکمی حاد و مزمن شریانی، زخم‌های دیابتی، تنگی شریان کاروتید و مطالعه NASCET، امبولکتومی و تومورهای پوستی (BCC و ملانوم) بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch03-bleeding',
          title: 'فصل ۳: خونریزی جراحی، انتقال خون و انعقاد (Surgical Bleeding & Transfusion)',
          shortTitle: 'خونریزی جراحی و ترانسفوزیون',
          badge: '9 سوال',
          totalQuestions: 9,
          estimatedMinutes: 20,
          fileUrl: './data/quizzes/surgery_surgical_bleeding_and_transfusion_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SURGICAL_BLEEDING_AND_TRANSFUSION_DATA)) ? window.SURGERY_SURGICAL_BLEEDING_AND_TRANSFUSION_DATA : [],
          description: 'مجموعه ۱۲ سوال تحلیلی عوارض انتقال خون (TRALI و TACO)، ارزیابی هموستاز و اختلالات پلاکت، هموفیلی و داروها بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch11-esophagus',
          title: 'فصل ۱۱: بیماری‌های مری و فتق هیاتال (Esophagus & Hiatal Hernia)',
          shortTitle: 'مری و فتق هیاتال',
          badge: '20 سوال',
          totalQuestions: 20,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_esophagus_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_ESOPHAGUS_DATA)) ? window.SURGERY_ESOPHAGUS_DATA : [],
          description: 'مجموعه ۲۲ سوال تحلیلی آشالازی، دیسفاژی، ریفلاکس گاستروازوفاژیال (GERD)، فتق پاراازوفاژیال، پرفوراسیون مری، سندرم بورهاو و بدخیمی‌های مری بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch13-small-intestine',
          title: 'فصل ۱۳: روده باریک (Small Intestine)',
          shortTitle: 'روده باریک',
          badge: '15 سوال',
          totalQuestions: 15,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_small_intestine_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SMALL_INTESTINE_DATA)) ? window.SURGERY_SMALL_INTESTINE_DATA : [],
          description: 'مجموعه ۱۹ سوال تحلیلی انسداد روده باریک، ایسکمی مزانتریک حاد و مزمن، بیماری کرون، نئوپلاسم‌های روده باریک (کارسینوئید و لنفوم)، سندرم روده کوتاه و فیستول‌های انتروکوتانئوس بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch06-burns',
          title: 'فصل ۶: سوختگی‌ها و آسیب‌های حرارتی (Burns & Thermal Injury)',
          shortTitle: 'سوختگی‌ها',
          badge: '13 سوال',
          totalQuestions: 13,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_burns_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_BURNS_DATA)) ? window.SURGERY_BURNS_DATA : [],
          description: 'مجموعه ۱۷ سوال تحلیلی فرمول پارک‌لند، مدیریت راه هوایی در آسیب استنشاقی، احیای مایعات، اسکاروتومی و سندرم کمپارتمان، مراقبت موضعی و پیوند در سوختگی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch18-endocrinology',
          title: 'فصل ۱۸: بیماری‌های جراحی غدد درون‌ریز (Surgical Endocrinology)',
          shortTitle: 'جراحی غدد درون‌ریز',
          badge: '22 سوال',
          totalQuestions: 22,
          estimatedMinutes: 35,
          fileUrl: './data/quizzes/surgery_surgical_endocrinology_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SURGICAL_ENDOCRINOLOGY_DATA)) ? window.SURGERY_SURGICAL_ENDOCRINOLOGY_DATA : [],
          description: 'مجموعه ۳۲ سوال تحلیلی بیماری‌های تیروئید و کانسر تیروئید، نئوپلازی‌های پاراتیروئید و هایپرپاراتیروئیدیسم اولیه و ثانویه، تومورهای آدرنال و سندرم‌های MEN بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch06-infections',
          title: 'فصل ۶: عفونت‌های جراحی و آنتی‌بیوتیک‌ها (Surgical Infections)',
          shortTitle: 'عفونت‌های جراحی',
          badge: '12 سوال',
          totalQuestions: 12,
          estimatedMinutes: 25,
          fileUrl: './data/quizzes/surgery_surgical_infections_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SURGICAL_INFECTIONS_DATA)) ? window.SURGERY_SURGICAL_INFECTIONS_DATA : [],
          description: 'مجموعه ۱۷ سوال تحلیلی طبقه‌بندی زخم‌ها، آنتی‌بیوتیک پروفیلاکسی، عفونت‌های نکروزان بافت نرم (NSTI)، گانگرن فورنیه، پریتونیت حاد و کاتتر دیالیز، کزاز و مارکرهای سپسیس بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch28-neurosurgery',
          title: 'فصل ۲۸: جراحی مغز، اعصاب و ستون فقرات (Neurosurgery)',
          shortTitle: 'جراحی مغز و اعصاب',
          badge: '38 سوال',
          totalQuestions: 38,
          estimatedMinutes: 50,
          fileUrl: './data/quizzes/surgery_neurosurgery_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_NEUROSURGERY_DATA)) ? window.SURGERY_NEUROSURGERY_DATA : [],
          description: 'مجموعه ۴۷ سوال تحلیلی ترومای سر و مغز (EDH, SDH, کانتوژن)، تروما و آسیب‌های نخاعی، شکستگی‌های ستون فقرات (جفرسون، دنس، جلاد، شانس)، بیماری‌های دژنراتیو دیسک و تنگی کانال، تومورها و بیماری‌های عروقی مغز بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch14-trauma',
          title: 'فصل ۱۴: ترومای قفسه سینه، شکم، لگن و گردن (Thoracoabdominal, Pelvic & Neck Trauma)',
          shortTitle: 'ترومای توراکوآبدومینال و گردن',
          badge: '24 سوال',
          totalQuestions: 24,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_trauma_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_TRAUMA_DATA)) ? window.SURGERY_TRAUMA_DATA : [],
          description: 'مجموعه ۲۶ سوال تحلیلی هموتوراکس حجیم و توراکوتومی اورژانس، ترومای نافذ گردن و زون‌های سه‌گانه، شکستگی‌های لگن و آنژیوامبولیزاسیون، آسیب دیافراگم، قفسه سینه مواج (Flail Chest)، ترومای نافذ شکم و فلانک بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch17-breast',
          title: 'فصل ۱۷: بیماری‌های پستان (Breast Disease)',
          shortTitle: 'بیماری‌های پستان',
          badge: '17 سوال',
          totalQuestions: 17,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_breast_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_BREAST_DATA)) ? window.SURGERY_BREAST_DATA : [],
          description: 'مجموعه سوالات تحلیلی سرطان پستان، انواع پاتولوژی (موسینوس، داکتال، فیلودس)، غربالگری و ماموگرافی، ژنیکوماستی و اندیکاسیون‌های جراحی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch14-colon-rectum',
          title: 'فصل ۱۴: بیماری‌های کولون، رکتوم و مقعد (Diseases of the Colon, Rectum & Anus)',
          shortTitle: 'کولون، رکتوم و مقعد',
          badge: '29 سوال',
          totalQuestions: 29,
          estimatedMinutes: 45,
          fileUrl: './data/quizzes/surgery_colon_and_rectum_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_COLON_AND_RECTUM_DATA)) ? window.SURGERY_COLON_AND_RECTUM_DATA : [],
          description: 'مجموعه سوالات تحلیلی خونریزی دستگاه گوارش تحتانی، هموروئید، فیستول و آبسه آنورکتال، غربالگری و مرحله‌بندی سرطان‌های کولورکتال، سندرم‌های لینچ و FAP، ولولوس سیگموئید، دیورتیکولیت و سندرم اوگیلوی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch21-pediatrics',
          title: 'فصل ۲۱: جراحی اطفال (Pediatric Surgery)',
          shortTitle: 'جراحی اطفال',
          badge: '9 سوال',
          totalQuestions: 9,
          estimatedMinutes: 30,
          fileUrl: './data/quizzes/surgery_pediatric_surgery_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_PEDIATRIC_SURGERY_DATA)) ? window.SURGERY_PEDIATRIC_SURGERY_DATA : [],
          description: 'مجموعه سوالات تحلیلی جراحی کودکان شامل کریپتورکیدیسم و ارکیدوپکسی، تنگی هیپرتروفیک پیلور، اینتوساسپشن، آترزی مری و فیستول تراکئوازوفاژیال، توده‌های گردنی (کیست تیروگلوسال)، تراتوم ساکروکوکسیژیال و تومورهای کبدی کودکان بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch20-transplantation',
          title: 'فصل ۲۰: پیوند اعضا و ایمونولوژی (Transplantation)',
          shortTitle: 'پیوند اعضا',
          badge: '6 سوال',
          totalQuestions: 6,
          estimatedMinutes: 20,
          fileUrl: './data/quizzes/surgery_transplantation_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_TRANSPLANTATION_DATA)) ? window.SURGERY_TRANSPLANTATION_DATA : [],
          description: 'مجموعه سوالات تحلیلی پیوند اعضا شامل ارزیابی مرگ مغزی، اهدا پس از مرگ قلبی (DCD)، حفاظت و نگهداری از ارگان (Organ Preservation)، ایمونولوژی و HLA، پیوند کلیه، کبد، قلب و ریه و داروهای سرکوب‌کننده ایمنی بر اساس رفرنس لارنس.'
        },
        {
          id: 'surgery-ch03-nutrition',
          title: 'فصل ۳: تغذیه در جراحی (Surgical Nutrition)',
          shortTitle: 'تغذیه در جراحی',
          badge: '5 سوال',
          totalQuestions: 5,
          estimatedMinutes: 20,
          fileUrl: './data/quizzes/surgery_surgical_nutrition_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_SURGICAL_NUTRITION_DATA)) ? window.SURGERY_SURGICAL_NUTRITION_DATA : [],
          description: 'مجموعه سوالات تحلیلی تغذیه در جراحی بر اساس رفرنس لارنس شامل اصول و اندیکاسیون‌های TPN و EN، عوارض TPN، ایمونونوترینت‌ها (گلوتامین، آرژینین، امگا ۳)، الکترولیت‌ها و تعادل نیتروژن، و شاخص‌های آزمایشگاهی ارزیابی وضعیت تغذیه.'
        },
        {
          id: 'surgery-ch22-23-cardiothoracic',
          title: 'فصل ۲۲ و ۲۳: جراحی قفسه سینه و قلب (Cardiothoracic Surgery)',
          shortTitle: 'جراحی توراکس و قلب',
          badge: '44 سوال',
          totalQuestions: 44,
          estimatedMinutes: 50,
          fileUrl: './data/quizzes/surgery_cardiothoracic_surgery_quiz.json',
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.SURGERY_CARDIOTHORACIC_SURGERY_DATA)) ? window.SURGERY_CARDIOTHORACIC_SURGERY_DATA : [],
          description: 'مجموعه سوالات تحلیلی جراحی قفسه سینه و قلب بر اساس رفرنس لارنس شامل سرطان ریه، توده‌های مدیاستن و تیموما، پنوموتوراکس و پلورال افیوژن، تومورهای جدار سینه، CABG و مطالعه SYNTAX، بای‌پس قلبی-ریوی و کاردیوپلژی، بیماری‌های دریچه‌ای (عمل Ross و پروتزها)، نقایص مادرزادی (ASD, VSD, فالوت)، حمایت مکانیکی IABP و دیسکسیون آئورت.'
        }
      ]
    },
    {
      id: 'obgyn',
      title: 'بانک جامع سوالات زنان و مامایی (QB Series & بکمن)',
      shortTitle: 'زنان و مامایی',
      category: 'زنان و زایمان',
      categoryColor: '#db2777',
      description: 'مجموعه سوالات امتحانی زنان و مامایی (ارتقاء، پرانترنی، پایان ترم و پره‌تست بکمن) از سری QB دکتر کامران احمدی همراه با پاسخنامه تشریحی و نکات کلیدی.',
      chapters: [
        {
          id: 'obgyn-all',
          title: 'همه مباحث (آزمون جامع زنان و مامایی)',
          shortTitle: 'آزمون جامع زنان و مامایی',
          badge: "1034 سوال",
          totalQuestions: 1034,
          estimatedMinutes: 1034,
          isAll: true
        },
        {
          id: "obgyn-ch01",
          title: "فصل ۱: معاینه و مراقبت از سلامت زنان",
          shortTitle: "معاینه و شرح‌حال زنان",
          badge: "19 سوال",
          totalQuestions: 19,
          estimatedMinutes: 20,
          fileUrl: "./data/quizzes/obgyn_ch01_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch01_data.js?v=20261228",
          globalVar: "OBGYN_CH01_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH01_DATA)) ? window.OBGYN_CH01_DATA : [],
          description: "مجموعه 19 سوال امتحانی «معاینه و شرح‌حال زنان» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch02",
          title: "فصل ۲: غربالگری و پیشگیری در زنان",
          shortTitle: "غربالگری و پیشگیری",
          badge: "42 سوال",
          totalQuestions: 42,
          estimatedMinutes: 42,
          fileUrl: "./data/quizzes/obgyn_ch02_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch02_data.js?v=20261228",
          globalVar: "OBGYN_CH02_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH02_DATA)) ? window.OBGYN_CH02_DATA : [],
          description: "مجموعه 42 سوال امتحانی «غربالگری و پیشگیری» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch03",
          title: "فصل ۳: اخلاقیات، مسئولیت و ایمنی بیمار",
          shortTitle: "اخلاق، مسئولیت و ایمنی",
          badge: "31 سوال",
          totalQuestions: 31,
          estimatedMinutes: 31,
          fileUrl: "./data/quizzes/obgyn_ch03_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch03_data.js?v=20261228d",
          globalVar: "OBGYN_CH03_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH03_DATA)) ? window.OBGYN_CH03_DATA : [],
          description: "مجموعه 31 سوال امتحانی «اخلاق، مسئولیت و ایمنی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch04",
          title: "فصل ۴: جنین‌شناسی و آناتومی",
          shortTitle: "جنین‌شناسی و آناتومی",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/obgyn_ch04_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch04_data.js?v=20261228",
          globalVar: "OBGYN_CH04_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH04_DATA)) ? window.OBGYN_CH04_DATA : [],
          description: "مجموعه 32 سوال امتحانی «جنین‌شناسی و آناتومی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch05",
          title: "فصل ۵: فیزیولوژی مادر و جنین",
          shortTitle: "فیزیولوژی مادر و جنین",
          badge: "36 سوال",
          totalQuestions: 36,
          estimatedMinutes: 36,
          fileUrl: "./data/quizzes/obgyn_ch05_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch05_data.js?v=20261228",
          globalVar: "OBGYN_CH05_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH05_DATA)) ? window.OBGYN_CH05_DATA : [],
          description: "مجموعه 36 سوال امتحانی «فیزیولوژی مادر و جنین» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch06",
          title: "فصل ۶: مراقبت‌های قبل از حاملگی و قبل از زایمان",
          shortTitle: "مراقبت پیش و حین بارداری",
          badge: "88 سوال",
          totalQuestions: 88,
          estimatedMinutes: 88,
          fileUrl: "./data/quizzes/obgyn_ch06_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch06_data.js?v=20261228",
          globalVar: "OBGYN_CH06_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH06_DATA)) ? window.OBGYN_CH06_DATA : [],
          description: "مجموعه 88 سوال امتحانی «مراقبت پیش و حین بارداری» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch07",
          title: "فصل ۷: ژنتیک و اختلالات ژنتیک در زنان و مامایی",
          shortTitle: "ژنتیک در زنان و مامایی",
          badge: "37 سوال",
          totalQuestions: 37,
          estimatedMinutes: 37,
          fileUrl: "./data/quizzes/obgyn_ch07_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch07_data.js?v=20261228d",
          globalVar: "OBGYN_CH07_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH07_DATA)) ? window.OBGYN_CH07_DATA : [],
          description: "مجموعه 37 سوال امتحانی «ژنتیک در زنان و مامایی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch08",
          title: "فصل ۸: مراقبت‌های حین زایمان",
          shortTitle: "مراقبت حین زایمان",
          badge: "40 سوال",
          totalQuestions: 40,
          estimatedMinutes: 40,
          fileUrl: "./data/quizzes/obgyn_ch08_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch08_data.js?v=20261228",
          globalVar: "OBGYN_CH08_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH08_DATA)) ? window.OBGYN_CH08_DATA : [],
          description: "مجموعه 40 سوال امتحانی «مراقبت حین زایمان» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch09",
          title: "فصل ۹: لیبر غیرطبیعی و نظارت بر جنین در طول مدت زایمان",
          shortTitle: "زایمان غیرطبیعی و پایش جنین",
          badge: "73 سوال",
          totalQuestions: 73,
          estimatedMinutes: 73,
          fileUrl: "./data/quizzes/obgyn_ch09_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch09_data.js?v=20261228",
          globalVar: "OBGYN_CH09_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH09_DATA)) ? window.OBGYN_CH09_DATA : [],
          description: "مجموعه 73 سوال امتحانی «زایمان غیرطبیعی و پایش جنین» بر اساس QB Series - زنان و مامایی ۱ با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch10",
          title: "فصل ۱۰: مراقبت‌های فوری از نوزادان",
          shortTitle: "مراقبت فوری از نوزاد",
          badge: "28 سوال",
          totalQuestions: 28,
          estimatedMinutes: 28,
          fileUrl: "./data/quizzes/obgyn_ch10_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch10_data.js?v=20261228",
          globalVar: "OBGYN_CH10_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH10_DATA)) ? window.OBGYN_CH10_DATA : [],
          description: "مجموعه 28 سوال امتحانی «مراقبت فوری از نوزاد» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch11",
          title: "فصل ۱۱: مراقبت‌های بعد از زایمان",
          shortTitle: "مراقبت‌های پس از زایمان",
          badge: "31 سوال",
          totalQuestions: 31,
          estimatedMinutes: 31,
          fileUrl: "./data/quizzes/obgyn_ch11_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch11_data.js?v=20261228",
          globalVar: "OBGYN_CH11_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH11_DATA)) ? window.OBGYN_CH11_DATA : [],
          description: "مجموعه 31 سوال امتحانی «مراقبت‌های پس از زایمان» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch12",
          title: "فصل ۱۲: خونریزی بعد از زایمان",
          shortTitle: "خونریزی پس از زایمان (PPH)",
          badge: "33 سوال",
          totalQuestions: 33,
          estimatedMinutes: 33,
          fileUrl: "./data/quizzes/obgyn_ch12_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch12_data.js?v=20261228",
          globalVar: "OBGYN_CH12_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH12_DATA)) ? window.OBGYN_CH12_DATA : [],
          description: "مجموعه 33 سوال امتحانی «خونریزی پس از زایمان (PPH)» بر اساس QB Series - زنان و مامایی ۱ با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch13",
          title: "فصل ۱۳: حاملگی چندقلویی",
          shortTitle: "حاملگی چندقلویی",
          badge: "37 سوال",
          totalQuestions: 37,
          estimatedMinutes: 37,
          fileUrl: "./data/quizzes/obgyn_ch13_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch13_data.js?v=20261228d",
          globalVar: "OBGYN_CH13_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH13_DATA)) ? window.OBGYN_CH13_DATA : [],
          description: "مجموعه 37 سوال امتحانی «حاملگی چندقلویی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch14",
          title: "فصل ۱۴: اختلالات رشد جنین (محدودیت رشد جنینی و ماکروزومی)",
          shortTitle: "FGR و ماکروزومی",
          badge: "31 سوال",
          totalQuestions: 31,
          estimatedMinutes: 31,
          fileUrl: "./data/quizzes/obgyn_ch14_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch14_data.js?v=20261228d",
          globalVar: "OBGYN_CH14_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH14_DATA)) ? window.OBGYN_CH14_DATA : [],
          description: "مجموعه 31 سوال امتحانی «FGR و ماکروزومی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch15",
          title: "فصل ۱۵: پره‌ترم لیبر",
          shortTitle: "لیبر پره‌ترم",
          badge: "31 سوال",
          totalQuestions: 31,
          estimatedMinutes: 31,
          fileUrl: "./data/quizzes/obgyn_ch15_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch15_data.js?v=20261228d",
          globalVar: "OBGYN_CH15_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH15_DATA)) ? window.OBGYN_CH15_DATA : [],
          description: "مجموعه 31 سوال امتحانی «لیبر پره‌ترم» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch16",
          title: "فصل ۱۶: خونریزی‌های سه ماهه سوّم حاملگی",
          shortTitle: "خونریزی سه‌ماهه سوم",
          badge: "43 سوال",
          totalQuestions: 43,
          estimatedMinutes: 43,
          fileUrl: "./data/quizzes/obgyn_ch16_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch16_data.js?v=20261228d",
          globalVar: "OBGYN_CH16_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH16_DATA)) ? window.OBGYN_CH16_DATA : [],
          description: "مجموعه 43 سوال امتحانی «خونریزی سه‌ماهه سوم» بر اساس زنان و مامایی ۱ (سری QB - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch17",
          title: "فصل ۱۷: پارگی پیش از موعد پرده‌ها",
          shortTitle: "پارگی زودرس پرده‌ها (PROM)",
          badge: "25 سوال",
          totalQuestions: 25,
          estimatedMinutes: 25,
          fileUrl: "./data/quizzes/obgyn_ch17_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch17_data.js?v=20261228d",
          globalVar: "OBGYN_CH17_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH17_DATA)) ? window.OBGYN_CH17_DATA : [],
          description: "مجموعه 25 سوال امتحانی «پارگی زودرس پرده‌ها (PROM)» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch18",
          title: "فصل ۱۸: حاملگی پُست‌ترم",
          shortTitle: "حاملگی پست‌ترم",
          badge: "26 سوال",
          totalQuestions: 26,
          estimatedMinutes: 26,
          fileUrl: "./data/quizzes/obgyn_ch18_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch18_data.js?v=20261229",
          globalVar: "OBGYN_CH18_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH18_DATA)) ? window.OBGYN_CH18_DATA : [],
          description: "مجموعه 26 سوال امتحانی «حاملگی پست‌ترم» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch19",
          title: "فصل ۱۹: حاملگی اکتوپیک و سقط",
          shortTitle: "حاملگی خارج‌رحمی و سقط",
          badge: "42 سوال",
          totalQuestions: 42,
          estimatedMinutes: 42,
          fileUrl: "./data/quizzes/obgyn_ch19_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch19_data.js?v=20261229",
          globalVar: "OBGYN_CH19_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH19_DATA)) ? window.OBGYN_CH19_DATA : [],
          description: "مجموعه 42 سوال امتحانی «حاملگی خارج‌رحمی و سقط» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch20",
          title: "فصل ۲۰: اختلالات آندوکرین در حاملگی",
          shortTitle: "اختلالات غدد درون‌ریز",
          badge: "60 سوال",
          totalQuestions: 60,
          estimatedMinutes: 60,
          fileUrl: "./data/quizzes/obgyn_ch20_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch20_data.js?v=20261229",
          globalVar: "OBGYN_CH20_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH20_DATA)) ? window.OBGYN_CH20_DATA : [],
          description: "مجموعه 60 سوال امتحانی «اختلالات غدد درون‌ریز» بر اساس زنان و مامایی ۱ (QB Series - انتشارات دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch21",
          title: "فصل ۲۱: عوارض گوارشی، کلیوی و جراحی",
          shortTitle: "عوارض گوارشی، کلیوی و جراحی",
          badge: "40 سوال",
          totalQuestions: 40,
          estimatedMinutes: 40,
          fileUrl: "./data/quizzes/obgyn_ch21_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch21_data.js?v=20261229",
          globalVar: "OBGYN_CH21_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH21_DATA)) ? window.OBGYN_CH21_DATA : [],
          description: "مجموعه 40 سوال امتحانی «عوارض گوارشی، کلیوی و جراحی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch22",
          title: "فصل ۲۲: اختلالات قلبی - عروقی و تنفسی",
          shortTitle: "اختلالات قلبی و تنفسی",
          badge: "81 سوال",
          totalQuestions: 81,
          estimatedMinutes: 81,
          fileUrl: "./data/quizzes/obgyn_ch22_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch22_data.js?v=20261229",
          globalVar: "OBGYN_CH22_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH22_DATA)) ? window.OBGYN_CH22_DATA : [],
          description: "مجموعه 81 سوال امتحانی «اختلالات قلبی و تنفسی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch23",
          title: "فصل ۲۳: عوارض هماتولوژیک و ایمنولوژیک حاملگی",
          shortTitle: "عوارض هماتولوژیک و ایمونولوژیک",
          badge: "31 سوال",
          totalQuestions: 31,
          estimatedMinutes: 31,
          fileUrl: "./data/quizzes/obgyn_ch23_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch23_data.js?v=20261229",
          globalVar: "OBGYN_CH23_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH23_DATA)) ? window.OBGYN_CH23_DATA : [],
          description: "مجموعه 31 سوال امتحانی «عوارض هماتولوژیک و ایمونولوژیک» بر اساس زنان و مامایی ۱ (مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی - QB Series) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch24",
          title: "فصل ۲۴: بیماری‌های عفونی",
          shortTitle: "عفونت‌های بارداری",
          badge: "69 سوال",
          totalQuestions: 69,
          estimatedMinutes: 69,
          fileUrl: "./data/quizzes/obgyn_ch24_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch24_data.js?v=20261229",
          globalVar: "OBGYN_CH24_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH24_DATA)) ? window.OBGYN_CH24_DATA : [],
          description: "مجموعه 69 سوال امتحانی «عفونت‌های بارداری» بر اساس زنان و مامایی ۱ (OB Series - دکتر کامران احمدی) با پاسخنامه تشریحی."
        },
        {
          id: "obgyn-ch25",
          title: "فصل ۲۵: اختلالات نورولوژیک و روانپزشکی",
          shortTitle: "اختلالات نورولوژیک و روان‌پزشکی",
          badge: "28 سوال",
          totalQuestions: 28,
          estimatedMinutes: 28,
          fileUrl: "./data/quizzes/obgyn_ch25_quiz.json",
          dataScript: "./data/quizzes/obgyn_ch25_data.js?v=20261229",
          globalVar: "OBGYN_CH25_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.OBGYN_CH25_DATA)) ? window.OBGYN_CH25_DATA : [],
          description: "مجموعه 28 سوال امتحانی «اختلالات نورولوژیک و روان‌پزشکی» بر اساس زنان و مامایی ۱ (QB Series - مؤسسه فرهنگی انتشاراتی دکتر کامران احمدی) با پاسخنامه تشریحی."
        }
      ]
    },
    {
      id: 'demography',
      title: 'بانک جامع سوالات اصول جمعیت‌شناسی و سلامت جمعیت',
      shortTitle: 'اصول جمعیت‌شناسی',
      category: 'اصول جمعیت‌شناسی',
      categoryColor: '#0d9488',
      description: 'مجموعه سوالات تحلیلی و محاسباتی اصول جمعیت‌شناسی و پزشکی اجتماعی؛ شامل شاخص‌های جمعیتی، سلامت خانواده، مادران، کودکان، میانسالان، سالمندان و بهداشت روان در شبکه PHC.',
      chapters: [
        {
          id: 'demography-all',
          title: 'همه مباحث (آزمون جامع اصول جمعیت‌شناسی)',
          shortTitle: 'آزمون جامع جمعیت‌شناسی',
          badge: "544 سوال",
          totalQuestions: 544,
          estimatedMinutes: 544,
          isAll: true
        },
        {
          id: "demography-ch09",
          title: "فصل 1: جمعیت‌شناسی پزشکی",
          shortTitle: "جمعیت‌شناسی پزشکی",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch09_quiz.json",
          dataScript: "./data/quizzes/demography_ch09_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH09_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH09_DATA)) ? window.DEMOGRAPHY_CH09_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «جمعیت‌شناسی پزشکی» بر اساس اسلایدهای درسی جمعیت‌شناسی پزشکی (دکتر ملیحه فرید)."
        },
        {
          id: "demography-ch17",
          title: "فصل 2: سلامت خانواده، چرخه زندگی و شاخص‌های باروری",
          shortTitle: "سلامت خانواده",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch17_quiz.json",
          dataScript: "./data/quizzes/demography_ch17_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH17_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH17_DATA)) ? window.DEMOGRAPHY_CH17_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت خانواده» بر اساس درسنامه و فایل‌های صوتی گروه پزشکی اجتماعی دانشگاه علوم پزشکی البرز (دکتر ملیحه فرید)."
        },
        {
          id: "demography-ch04",
          title: "فصل 3: بهداشت پیش از ازدواج",
          shortTitle: "بهداشت پیش از ازدواج",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch04_quiz.json",
          dataScript: "./data/quizzes/demography_ch04_data.js?v=20261218",
          globalVar: "DEMOGRAPHY_CH04_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH04_DATA)) ? window.DEMOGRAPHY_CH04_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «بهداشت پیش از ازدواج» بر اساس اسلایدها و تدریس صوتی گروه پزشکی اجتماعی (دکتر ملیحه فرید)."
        },
        {
          id: "demography-ch02",
          title: "فصل 4: روش‌های پیشگیری از بارداری و تنظیم خانواده",
          shortTitle: "پیشگیری از بارداری",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch02_quiz.json",
          dataScript: "./data/quizzes/demography_ch02_data.js?v=20261218",
          globalVar: "DEMOGRAPHY_CH02_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH02_DATA)) ? window.DEMOGRAPHY_CH02_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «پیشگیری از بارداری» بر اساس اسلاید و تدریس صوتی دکتر ملیحه فرید (متخصص پزشکی اجتماعی، دانشکده پزشکی)."
        },
        {
          id: "demography-ch12",
          title: "فصل 5: روش‌های پیشگیری از بارداری (تزریقی، کاشتنی، غیرهورمونی، IUD، دائمی و اضطراری)",
          shortTitle: "روش‌های پیشگیری از بارداری",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch12_quiz.json",
          dataScript: "./data/quizzes/demography_ch12_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH12_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH12_DATA)) ? window.DEMOGRAPHY_CH12_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «روش‌های پیشگیری از بارداری» بر اساس کلیات جامع بهداشت عمومی."
        },
        {
          id: "demography-ch14",
          title: "فصل 6: سلامت مادران، مراقبت‌های پیش از بارداری و زایمان ایمن",
          shortTitle: "سلامت مادران",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch14_quiz.json",
          dataScript: "./data/quizzes/demography_ch14_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH14_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH14_DATA)) ? window.DEMOGRAPHY_CH14_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت مادران» بر اساس اسلایدها و درس‌نامه صوتی سلامت مادران (دکتر ملیحه فرید، متخصص پزشکی اجتماعی)."
        },
        {
          id: "demography-ch16",
          title: "فصل 7: مراقبت‌های پس از وضع حمل، اصول سلامت و شاخص‌های مرگ‌ومیر مادران",
          shortTitle: "سلامت و مرگ‌ومیر مادران",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch16_quiz.json",
          dataScript: "./data/quizzes/demography_ch16_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH16_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH16_DATA)) ? window.DEMOGRAPHY_CH16_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت و مرگ‌ومیر مادران» بر اساس اسلایدها و فایل صوتی جلسه آموزشی مراقبت‌های بعد از وضع حمل و سلامت مادران."
        },
        {
          id: "demography-ch11",
          title: "فصل 8: مراقبت‌های ادغام‌یافته سلامت مادران (برنامه کشوری مادری ایمن)",
          shortTitle: "سلامت مادران (مادری ایمن)",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch11_quiz.json",
          dataScript: "./data/quizzes/demography_ch11_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH11_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH11_DATA)) ? window.DEMOGRAPHY_CH11_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت مادران (مادری ایمن)» بر اساس برنامه کشوری مادری ایمن: مراقبت‌های ادغام‌یافته سلامت مادران (راهنمای خدمات خارج بیمارستانی)."
        },
        {
          id: "demography-ch10",
          title: "فصل 9: نوزاد سالم و نوزاد آسیب‌پذیر",
          shortTitle: "نوزاد سالم و آسیب‌پذیر",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch10_quiz.json",
          dataScript: "./data/quizzes/demography_ch10_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH10_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH10_DATA)) ? window.DEMOGRAPHY_CH10_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «نوزاد سالم و آسیب‌پذیر» بر اساس کتاب جامع بهداشت عمومی، جلد اوّل."
        },
        {
          id: "demography-ch08",
          title: "فصل 10: رشد و نمو کودکان",
          shortTitle: "رشد و نمو کودکان",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch08_quiz.json",
          dataScript: "./data/quizzes/demography_ch08_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH08_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH08_DATA)) ? window.DEMOGRAPHY_CH08_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «رشد و نمو کودکان» بر اساس اسلایدهای درسی گروه پزشکی اجتماعی (ملیحه فرید، دانشگاه علوم پزشکی البرز)."
        },
        {
          id: "demography-ch03",
          title: "فصل 11: تغذیه شیرخوار و کودک: شیر مادر، شیر مصنوعی و تغذیه تکمیلی",
          shortTitle: "تغذیه شیرخوار و کودک",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch03_quiz.json",
          dataScript: "./data/quizzes/demography_ch03_data.js?v=20261218",
          globalVar: "DEMOGRAPHY_CH03_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH03_DATA)) ? window.DEMOGRAPHY_CH03_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «تغذیه شیرخوار و کودک» بر اساس اسلایدهای آموزشی تغذیه شیرخوار و کودک (مبتنی بر بوکلت مراقبت کودک سالم)."
        },
        {
          id: "demography-ch05",
          title: "فصل 12: مراقبت‌های ادغام‌یافته کودک سالم و ناخوشی‌های اطفال (مانا)",
          shortTitle: "کودک سالم و مانا",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch05_quiz.json",
          dataScript: "./data/quizzes/demography_ch05_data.js?v=20261218",
          globalVar: "DEMOGRAPHY_CH05_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH05_DATA)) ? window.DEMOGRAPHY_CH05_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «کودک سالم و مانا» بر اساس بوکلت‌های مراقبت‌های ادغام‌یافته کودک سالم و ناخوشی‌های اطفال (مانا) - ویژه پزشک."
        },
        {
          id: "demography-ch06",
          title: "فصل 13: سلامت نوجوانی، بلوغ و بهداشت مدارس",
          shortTitle: "سلامت نوجوانی و بلوغ",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch06_quiz.json",
          dataScript: "./data/quizzes/demography_ch06_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH06_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH06_DATA)) ? window.DEMOGRAPHY_CH06_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت نوجوانی و بلوغ» بر اساس اسلایدهای درسی سلامت نوجوانی و بلوغ."
        },
        {
          id: "demography-ch13",
          title: "فصل 14: مراقبت‌های ادغام‌یافته سلامت میانسالان (فعالیت فیزیکی، تغییر رفتار، دخانیات، مواد، سلامت روان، ایراپن و خشونت خانگی)",
          shortTitle: "مراقبت‌های سلامت میانسالان",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch13_quiz.json",
          dataScript: "./data/quizzes/demography_ch13_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH13_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH13_DATA)) ? window.DEMOGRAPHY_CH13_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «مراقبت‌های سلامت میانسالان» بر اساس اسلایدها و فایل صوتی آموزشی مراقبت‌های ادغام‌یافته سلامت میانسالان."
        },
        {
          id: "demography-ch15",
          title: "فصل 15: ارزیابی دوره‌ای سلامت باروری زنان میانسال (۳۰ تا ۵۹ سال) و غربالگری سرطان‌های زنان",
          shortTitle: "سلامت باروری زنان میانسال",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch15_quiz.json",
          dataScript: "./data/quizzes/demography_ch15_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH15_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH15_DATA)) ? window.DEMOGRAPHY_CH15_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت باروری زنان میانسال» بر اساس برنامه کشوری مراقبت‌های ادغام‌یافته سلامت میانسالان (بوکلت ماما - زنان ۳۰ تا ۵۹ سال)."
        },
        {
          id: "demography-ch07",
          title: "فصل 16: سلامت سالمندان",
          shortTitle: "سلامت سالمندان",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch07_quiz.json",
          dataScript: "./data/quizzes/demography_ch07_data.js?v=20261219",
          globalVar: "DEMOGRAPHY_CH07_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH07_DATA)) ? window.DEMOGRAPHY_CH07_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت سالمندان» بر اساس اسلایدهای درسی سلامت سالمندان (Geriatric Health)."
        },
        {
          id: "demography-ch01",
          title: "فصل 17: بهداشت و سلامت روان در جامعه و شبکه مراقبت‌های بهداشتی اولیه",
          shortTitle: "سلامت روان",
          badge: "32 سوال",
          totalQuestions: 32,
          estimatedMinutes: 32,
          fileUrl: "./data/quizzes/demography_ch01_quiz.json",
          dataScript: "./data/quizzes/demography_ch01_data.js?v=20261218",
          globalVar: "DEMOGRAPHY_CH01_DATA",
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.DEMOGRAPHY_CH01_DATA)) ? window.DEMOGRAPHY_CH01_DATA : [],
          description: "مجموعه 32 سوال تحلیلی و محاسباتی مبحث «سلامت روان» بر اساس اسلایدها و ویس آموزشی گروه پزشکی اجتماعی (دکتر ملیحه فرید)."
        }
      ]
    },
    {
      id: 'traditional-medicine',
      title: 'بانک نمونه سوالات طب سنتی',
      shortTitle: 'طب سنتی',
      category: 'طب سنتی و ایرانی',
      categoryColor: '#059669',
      description: 'مجموعه ۸۰ نمونه سوال امتحانی طب سنتی و طب ایرانی همراه با کلید رسمی پاسخنامه؛ طراحی‌شده برای مرور سریع و خودارزیابی در حالت آموزشی و شبیه‌ساز آزمون.',
      chapters: [
        {
          id: 'traditional-medicine-all',
          title: 'همه مباحث (آزمون جامع طب سنتی)',
          shortTitle: 'آزمون جامع طب سنتی',
          badge: '80 سوال',
          totalQuestions: 80,
          estimatedMinutes: 80,
          isAll: true
        },
        {
          id: 'traditional-medicine-b1',
          title: 'بخش ۱: کلیات، تاریخچه، مزاج‌شناسی، اخلاط و تدابیر آب، غذا و فصول (سوال ۱ تا ۲۷)',
          shortTitle: 'کلیات، مزاج و تدابیر فصول',
          badge: '27 سوال',
          totalQuestions: 27,
          estimatedMinutes: 27,
          fileUrl: './data/quizzes/traditional_medicine_quiz.json',
          dataScript: './data/quizzes/traditional_medicine_data.js?v=20261226',
          globalVar: 'TRADITIONAL_MEDICINE_DATA',
          sliceRange: [0, 27],
          fallbackQuestions: [],
          description: 'سوالات ۱ تا ۲۷ نمونه سوالات امتحانی طب سنتی؛ شامل تاریخچه طب ایرانی، امور طبیعیه، مزاج‌ها، اخلاط، تدابیر تغذیه، آب و فصول چهارگانه.'
        },
        {
          id: 'traditional-medicine-b2',
          title: 'بخش ۲: سته ضروریه، تشخیص مزاج، غلات، حبوبات، گوشت‌ها و لبنیات (سوال ۲۸ تا ۵۴)',
          shortTitle: 'سته ضروریه، غلات و گوشت‌ها',
          badge: '27 سوال',
          totalQuestions: 27,
          estimatedMinutes: 27,
          fileUrl: './data/quizzes/traditional_medicine_quiz.json',
          dataScript: './data/quizzes/traditional_medicine_data.js?v=20261226',
          globalVar: 'TRADITIONAL_MEDICINE_DATA',
          sliceRange: [27, 54],
          fallbackQuestions: [],
          description: 'سوالات ۲۸ تا ۵۴ نمونه سوالات امتحانی طب سنتی؛ شامل خواب، ورزش، ماساژ، احتباس و استفراغ، اعراض نفسانی، تشخیص مزاج جبلی، غلات، حبوبات، گوشت‌ها و لبنیات.'
        },
        {
          id: 'traditional-medicine-b3',
          title: 'بخش ۳: خواص میوه‌ها، مغزها، گوشت‌ها و سبزیجات در طب ایرانی (سوال ۵۵ تا ۸۰)',
          shortTitle: 'میوه‌ها، مغزها و سبزیجات',
          badge: '26 سوال',
          totalQuestions: 26,
          estimatedMinutes: 26,
          fileUrl: './data/quizzes/traditional_medicine_quiz.json',
          dataScript: './data/quizzes/traditional_medicine_data.js?v=20261226',
          globalVar: 'TRADITIONAL_MEDICINE_DATA',
          sliceRange: [54, 80],
          fallbackQuestions: [],
          description: 'سوالات ۵۵ تا ۸۰ نمونه سوالات امتحانی طب سنتی؛ شامل مزاج و خواص میوه‌ها، مغزها، سبزیجات و مفردات غذایی در طب ایرانی.'
        }
      ]
    }
  ];

  class QuizRegistryService {
    constructor() {
      this.quizzes = [...INITIAL_QUIZZES];
      this.questionsCache = new Map();
      this.inflightScripts = new Map();

      const sliceQuestions = (rawList, entry) => {
        if (!Array.isArray(rawList)) return [];
        if (entry && Array.isArray(entry.sliceRange) && entry.sliceRange.length === 2) {
          return rawList.slice(entry.sliceRange[0], entry.sliceRange[1]);
        }
        return rawList;
      };
      this.sliceQuestions = sliceQuestions;

      const hydrateEntry = (entry) => {
        if (!entry || entry.isAll) return;
        if (entry.fileUrl && !entry.dataScript) {
          entry.dataScript = entry.fileUrl.replace('_quiz.json', '_data.js');
        }
        if (entry.fileUrl && !entry.globalVar) {
          const fileName = entry.fileUrl.split('/').pop().split('?')[0];
          entry.globalVar = fileName.replace('_quiz.json', '').toUpperCase() + '_DATA';
        }
        const preloadedRaw = (entry.fallbackQuestions && Array.isArray(entry.fallbackQuestions) && entry.fallbackQuestions.length > 0)
          ? entry.fallbackQuestions
          : (typeof window !== 'undefined' && entry.globalVar && Array.isArray(window[entry.globalVar]) ? window[entry.globalVar] : null);
        const preloaded = preloadedRaw ? sliceQuestions(preloadedRaw, entry) : null;
        if (preloaded && preloaded.length > 0) {
          this.questionsCache.set(entry.id, preloaded);
          entry.totalQuestions = preloaded.length;
          if (!entry.preserveBadge) entry.badge = `${preloaded.length} سوال`;
        }
      };

      // Hydrate lazy script metadata & any preloaded arrays
      this.quizzes.forEach(q => {
        if (q.chapters && Array.isArray(q.chapters)) {
          q.chapters.forEach(hydrateEntry);
        } else {
          hydrateEntry(q);
        }
      });
    }

    /**
     * Load a single quiz bank on demand via dynamic <script> tag injection (file:// & https:// safe)
     */
    loadScriptData(quiz) {
      if (!quiz || !quiz.dataScript || typeof document === 'undefined') {
        return Promise.resolve([]);
      }
      if (quiz.globalVar && Array.isArray(window[quiz.globalVar]) && window[quiz.globalVar].length > 0) {
        return Promise.resolve(window[quiz.globalVar]);
      }
      if (this.inflightScripts.has(quiz.dataScript)) {
        return this.inflightScripts.get(quiz.dataScript);
      }

      const promise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = quiz.dataScript;
        script.async = true;
        script.onload = () => {
          this.inflightScripts.delete(quiz.dataScript);
          const arr = (quiz.globalVar && Array.isArray(window[quiz.globalVar])) ? window[quiz.globalVar] : [];
          resolve(arr);
        };
        script.onerror = () => {
          this.inflightScripts.delete(quiz.dataScript);
          resolve([]);
        };
        document.body.appendChild(script);
      });

      this.inflightScripts.set(quiz.dataScript, promise);
      return promise;
    }

    /**
     * Get all registered quizzes that have questions
     */
    getAllQuizzes() {
      return this.quizzes.map(q => {
        if (q.chapters && Array.isArray(q.chapters)) {
          const individual = q.chapters.filter(c => !c.isAll);
          let sum = 0;
          let coreExamSum = 0;
          individual.forEach(c => {
            const cached = this.questionsCache.get(c.id);
            const count = (cached && cached.length) || c.totalQuestions || (c.fallbackQuestions && c.fallbackQuestions.length) || 0;
            sum += count;
            if (!c.practiceOnly) coreExamSum += count;
          });
          q.totalQuestions = sum;
          q.totalChapters = individual.length;
          q.badge = `${sum} سوال در ${individual.length} مبحث`;

          // Update 'all' chapter count and badge (excludes practiceOnly sequential recalls)
          const allCh = q.chapters.find(c => c.isAll);
          if (allCh) {
            allCh.totalQuestions = coreExamSum;
            allCh.badge = `${coreExamSum} سوال`;
          }
        }
        return q;
      }).filter(q => (q.totalQuestions || 0) > 0);
    }

    /**
     * Get single quiz or chapter metadata by ID
     */
    getQuizById(id) {
      for (const q of this.quizzes) {
        if (q.id === id) return q;
        if (q.chapters && Array.isArray(q.chapters)) {
          const ch = q.chapters.find(c => c.id === id);
          if (ch) {
            return {
              ...ch,
              category: q.category,
              categoryColor: q.categoryColor,
              parentQuizId: q.id
            };
          }
        }
      }
      return null;
    }

    /**
     * Set questions for a quiz or chapter
     */
    setQuizQuestions(quizId, questions) {
      if (!Array.isArray(questions) || questions.length === 0) return false;
      this.questionsCache.set(quizId, questions);
      const quiz = this.getQuizById(quizId);
      if (quiz) {
        quiz.totalQuestions = questions.length;
        quiz.badge = `${questions.length} سوال`;
        quiz.fallbackQuestions = questions;
      }
      return true;
    }

    /**
     * Register a new quiz dynamically
     */
    registerQuiz(quizConfig) {
      if (!quizConfig || !quizConfig.id) {
        console.error("Quiz configuration must have an id");
        return false;
      }
      
      const existingIdx = this.quizzes.findIndex(q => q.id === quizConfig.id);
      if (existingIdx >= 0) {
        this.quizzes[existingIdx] = { ...this.quizzes[existingIdx], ...quizConfig };
      } else {
        this.quizzes.push(quizConfig);
      }

      if (quizConfig.questions && Array.isArray(quizConfig.questions) && quizConfig.questions.length > 0) {
        this.questionsCache.set(quizConfig.id, quizConfig.questions);
        quizConfig.totalQuestions = quizConfig.questions.length;
        quizConfig.badge = `${quizConfig.questions.length} سوال`;
      }

      return true;
    }

    /**
     * Load questions for a specific quiz, chapter, or combined all
     */
    async loadQuestions(quizId) {
      // 0. Array or comma-separated list of chapters
      if (Array.isArray(quizId)) {
        const arrays = await Promise.all(quizId.map(id => this.loadQuestions(id)));
        return arrays.flat();
      }
      if (typeof quizId === 'string' && quizId.includes(',')) {
        const ids = quizId.split(',').map(s => s.trim()).filter(Boolean);
        const arrays = await Promise.all(ids.map(id => this.loadQuestions(id)));
        return arrays.flat();
      }

            // 1. Combined all questions for a course (e.g. 'ncd-all', 'surgery-all')
      const isAllForCourse = (typeof quizId === 'string' && quizId.endsWith('-all')) ? quizId.replace(/-all$/, '') : quizId;
      const targetCourse = this.getQuizById(isAllForCourse);
      if (targetCourse && targetCourse.chapters && (quizId.endsWith('-all') || quizId === isAllForCourse)) {
        const allCacheKey = `${targetCourse.id}-all`;
        if (this.questionsCache.has(allCacheKey)) {
          const cached = this.questionsCache.get(allCacheKey);
          if (cached && cached.length > 0) return cached;
        }

        const individual = targetCourse.chapters.filter(c => !c.isAll && !c.practiceOnly);
        const arrays = await Promise.all(individual.map(c => this.loadQuestions(c.id)));
        const combined = arrays.flat();
        if (combined.length > 0) {
          this.questionsCache.set(allCacheKey, combined);
          return combined;
        }
      }

      const quiz = this.getQuizById(quizId);
      if (!quiz) {
        throw new Error(`آزمونی با شناسه "${quizId}" یافت نشد.`);
      }

      const prepareQuestions = (rawList) => {
        if (!Array.isArray(rawList)) return [];
        return rawList.map((q, idx) => {
          const item = { ...q };
          if (!item.chapterId) item.chapterId = quizId;
          if (!item.globalId) {
            const idStr = String(item.id || '');
            if (idStr.startsWith('surg_') || idStr.startsWith('ncd_') || idStr.startsWith('rad_') || idStr.startsWith('demo_') || idStr.startsWith('trad_') || idStr.startsWith('obgyn')) {
              item.globalId = idStr;
            } else {
              item.globalId = `${quizId}_q${item.id || (idx + 1)}`;
            }
          }
          return item;
        });
      };

      // Check memory cache first
      if (this.questionsCache.has(quizId)) {
        const cached = this.questionsCache.get(quizId);
        if (cached && cached.length > 0) {
          const prepared = prepareQuestions(cached);
          this.questionsCache.set(quizId, prepared);
          quiz.totalQuestions = prepared.length;
          if (!quiz.preserveBadge) {
            quiz.badge = `${prepared.length} سوال`;
          }
          return prepared;
        }
      }

      // 1. Dynamic <script> injection (works 100% on both file:// and https://)
      if (quiz.dataScript) {
        const scriptQuestionsRaw = await this.loadScriptData(quiz);
        const scriptQuestions = this.sliceQuestions ? this.sliceQuestions(scriptQuestionsRaw, quiz) : scriptQuestionsRaw;
        if (scriptQuestions && scriptQuestions.length > 0) {
          const questions = prepareQuestions(scriptQuestions);
          this.questionsCache.set(quizId, questions);
          quiz.fallbackQuestions = questions;
          quiz.totalQuestions = questions.length;
          if (!quiz.preserveBadge) {
            quiz.badge = `${questions.length} سوال`;
          }
          return questions;
        }
      }

      // 2. Fallback: fetch JSON over HTTP(S) if available
      if (quiz.fileUrl) {
        try {
          const response = await fetch(quiz.fileUrl);
          if (response.ok) {
            const data = await response.json();
            const rawArr = Array.isArray(data) ? data : (data && Array.isArray(data.questions) ? data.questions : []);
            const rawQuestions = this.sliceQuestions ? this.sliceQuestions(rawArr, quiz) : rawArr;
            if (rawQuestions.length > 0) {
              const questions = prepareQuestions(rawQuestions);
              this.questionsCache.set(quizId, questions);
              quiz.totalQuestions = questions.length;
              if (!quiz.preserveBadge) {
                quiz.badge = `${questions.length} سوال`;
              }
              return questions;
            }
          }
        } catch (fetchErr) {
          console.warn(`Fetch for quiz ${quizId}:`, fetchErr.message);
        }
      }

      // 3. Embedded fallback if available
      if (quiz.fallbackQuestions && Array.isArray(quiz.fallbackQuestions) && quiz.fallbackQuestions.length > 0) {
        const slicedFallback = this.sliceQuestions ? this.sliceQuestions(quiz.fallbackQuestions, quiz) : quiz.fallbackQuestions;
        const questions = prepareQuestions(slicedFallback);
        this.questionsCache.set(quizId, questions);
        quiz.totalQuestions = questions.length;
        if (!quiz.preserveBadge) {
          quiz.badge = `${questions.length} سوال`;
        }
        return questions;
      }

      return [];
    }

    /**
     * Extract unique topics from questions array
     */
    extractTopics(questions) {
      if (!Array.isArray(questions)) return [];
      const topicMap = new Map();
      questions.forEach(q => {
        const t = (q.topic || 'عمومی').trim();
        topicMap.set(t, (topicMap.get(t) || 0) + 1);
      });
      return Array.from(topicMap.entries()).map(([topic, count]) => ({ topic, count }));
    }
  }

  // Export globally
  window.QuizRegistry = new QuizRegistryService();
  window.QUIZ_REGISTRY = window.QuizRegistry.getAllQuizzes();
})();
