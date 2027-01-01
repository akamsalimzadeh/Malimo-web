import Link from 'next/link';

import BrandMark from '@/components/BrandMark';

const SAMPLE_ROWS = [
  { label: 'سود کسب‌وکار', value: '۲٬۴۵۰٬۰۰۰', muted: false },
  { label: 'خرج کسب‌وکار', value: '۸۶۰٬۰۰۰', muted: false },
  { label: 'کرایه و قبوض', value: '۴۲۰٬۰۰۰', muted: false },
];

const FIELD_CHIPS = [
  'اقساط',
  'خرج منزل',
  'خرج کسب‌وکار با نام، تعداد و قیمت هر قلم',
  'کرایه کسب‌وکار و منزل',
  'قبض گاز، آب و برق',
  'سود هر مشتری با محصولات خریداری‌شده',
  'پول خارج از منبع درآمد',
];

const FEATURES = [
  {
    title: 'دفتر روزانه با تاریخ شمسی',
    body: 'هر روز را جدا ثبت کنید: درآمد، هزینه، کرایه‌ها، قبوض و سود مشتری‌ها. همه مبلغ‌ها به تومان و بدون اعشار.',
    span: 'lg:col-span-7',
  },
  {
    title: 'جمع‌بندی خودکار',
    body: 'سود کسب‌وکار، مجموع خرج و سود خالص همان لحظه محاسبه می‌شوند؛ لازم نیست چیزی را دستی جمع بزنید.',
    span: 'lg:col-span-5',
  },
  {
    title: 'نمودار روند مالی',
    body: 'روند درآمد، هزینه و سود خالص را روزانه، هفتگی، ماهانه یا سالانه ببینید.',
    span: 'lg:col-span-4',
  },
  {
    title: 'گزارش چاپی هفت بازه',
    body: 'گزارش امروز، هفتهٔ جاری و قبل، ماه جاری و قبل، سال جاری و قبل را چاپ کنید یا به PDF ببرید.',
    span: 'lg:col-span-4',
  },
  {
    title: 'همگام‌سازی ابری امن',
    body: 'با گوگل یا شمارهٔ موبایل وارد شوید. اطلاعات حساب روی سرور نگه‌داری می‌شود و در گوشی و وب یکسان است.',
    span: 'lg:col-span-4',
  },
];

const STEPS = [
  {
    number: '۱',
    title: 'روز را ثبت کنید',
    body: 'مبلغ‌ها و نام‌ها را وارد کنید. اقلام خرج و محصولات هر مشتری را می‌توانید جدا جدا بنویسید.',
  },
  {
    number: '۲',
    title: 'محاسبه را به مالیمو بسپارید',
    body: 'سود کسب‌وکار، خرج کل و سود خالص فوری حساب می‌شوند و در کارت خلاصهٔ روز می‌آیند.',
  },
  {
    number: '۳',
    title: 'گزارش بگیرید و همراه داشته باشید',
    body: 'گزارش چاپی بگیرید، روند را ببینید و اگر حساب دارید، اطلاعات در گوشی و وب هم‌زمان باشد.',
  },
];

const FAQS = [
  {
    question: 'آیا می‌توانم بدون ثبت‌نام از مالیمو استفاده کنم؟',
    answer:
      'بله. در برنامهٔ موبایل گزینهٔ «ادامه به عنوان مهمان» وجود دارد. اطلاعات مهمان فقط روی همان دستگاه ذخیره می‌شود و اگر دستگاه را گم کنید یا برنامه را حذف کنید، قابل بازیابی نیست.',
  },
  {
    question: 'اطلاعات حساب کاربری کجا نگه‌داری می‌شود؟',
    answer:
      'وقتی وارد حساب می‌شوید، داده‌های مالی فقط در پایگاه دادهٔ ابری Malimo نگه‌داری می‌شوند و روی گوشی ذخیره نمی‌شوند. برای همین در حالت حساب کاربری، ثبت و ویرایش به اینترنت نیاز دارد.',
  },
  {
    question: 'ورود با چه روش‌هایی انجام می‌شود؟',
    answer:
      'با حساب گوگل یا با شمارهٔ موبایل و رمز یک‌بار مصرف پیامکی. همین حساب روی وب‌سایت و برنامهٔ موبایل کار می‌کند.',
  },
  {
    question: 'اگر با گوشی ثبت‌نام کرده باشم، در وب هم می‌بینم؟',
    answer:
      'بله. کافی است در وب با همان روش ورود وارد شوید. داده‌ها از همان حساب ابری خوانده می‌شوند.',
  },
];

export default function HomePage() {
  return (
    <div className="bg-white text-ink">
      <header className="no-print sticky top-0 z-40 border-b border-navy/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3 rounded-lg">
            <BrandMark className="h-10 w-10" />
            <span className="leading-tight">
              <span className="block text-lg font-black text-navy">مالیمو</span>
              <span className="block text-[11px] text-secondary">پلتفرم مدیریت مالی</span>
            </span>
          </Link>
          <nav aria-label="ناوبری اصلی" className="hidden items-center gap-7 text-sm text-secondary md:flex">
            <a href="#features" className="hover:text-primary">امکانات</a>
            <a href="#how" className="hover:text-primary">روش کار</a>
            <a href="#sync" className="hover:text-primary">حساب ابری و مهمان</a>
            <a href="#faq" className="hover:text-primary">پرسش‌های پرتکرار</a>
          </nav>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition-colors hover:bg-deep"
          >
            ورود / ثبت‌نام
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden bg-navy text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-1.5 text-xs text-white/80">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                برنامهٔ موبایل و وب‌سایت
              </p>
              <h1 className="mt-6 text-4xl font-black leading-[1.35] sm:text-5xl sm:leading-[1.3]">
                دفتر مالی کسب‌وکار شما،
                <br />
                مرتب و همیشه همراه
              </h1>
              <p className="mt-6 max-w-xl text-base leading-8 text-white/75">
                مالیمو درآمد و هزینه‌های روزانهٔ کسب‌وکار شما را ثبت می‌کند، سود خالص را فوری حساب می‌کند و گزارش چاپی می‌سازد. اطلاعات مهمان روی دستگاه می‌ماند و اطلاعات حساب کاربری روی فضای ابری امن نگه‌داری می‌شود.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex min-h-12 items-center rounded-xl bg-primary px-7 text-sm font-bold text-white transition-colors hover:bg-deep"
                >
                  ورود یا ساخت حساب
                </Link>
                <a
                  href="#features"
                  className="inline-flex min-h-12 items-center rounded-xl border border-white/25 px-7 text-sm font-bold text-white transition-colors hover:border-white/60"
                >
                  دیدن امکانات
                </a>
              </div>
              <ul className="mt-10 flex flex-wrap gap-x-7 gap-y-2 text-xs text-white/65">
                <li>ثبت با تاریخ شمسی</li>
                <li>مبلغ‌ها به تومان</li>
                <li>بدون تبلیغ و بدون شلوغی</li>
              </ul>
            </div>

            {/* Ledger sheet sample */}
            <div className="relative mx-auto w-full max-w-md">
              <div
                aria-hidden
                className="absolute -bottom-4 -right-4 h-full w-full rounded-3xl border border-primary/40"
              />
              <div className="ledger-sheet relative rounded-3xl border border-white/15 bg-white p-6 text-ink shadow-none">
                <div className="flex items-start justify-between border-b-2 border-primary pb-4">
                  <div>
                    <p className="text-xs text-secondary">نمونهٔ دفتر روز</p>
                    <p className="mt-1 text-lg font-black text-navy">خلاصهٔ امروز</p>
                  </div>
                  <span className="rounded-lg bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary">
                    حساب ابری
                  </span>
                </div>

                <dl className="mt-2 text-sm">
                  {SAMPLE_ROWS.map((row) => (
                    <div
                      key={row.label}
                      className="flex h-12 items-center justify-between gap-4"
                    >
                      <dt className="text-secondary">{row.label}</dt>
                      <dd className="tnum font-bold text-navy">{row.value} تومان</dd>
                    </div>
                  ))}
                  <div className="flex h-16 items-center justify-between gap-4 border-t-2 border-primary/25 pt-2">
                    <dt className="font-black text-navy">سود خالص امروز</dt>
                    <dd className="tnum rounded-xl bg-primary px-4 py-2 text-base font-black text-white">
                      ۱٬۱۷۰٬۰۰۰ تومان
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center justify-between border-t border-navy/10 pt-4 text-[11px] text-secondary">
                  <span>همگام بین گوشی و وب</span>
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                    ذخیره شد
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Facts strip */}
        <section aria-label="ویژگی‌های کوتاه" className="border-b border-navy/10 bg-white">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-8 gap-y-4 px-5 py-7 text-sm text-navy sm:px-8 lg:grid-cols-4">
            <p className="border-r-2 border-primary pr-3">تاریخ شمسی، مبلغ به تومان</p>
            <p className="border-r-2 border-primary pr-3">محاسبهٔ خودکار سود خالص</p>
            <p className="border-r-2 border-primary pr-3">گزارش چاپی در هفت بازه</p>
            <p className="border-r-2 border-primary pr-3">ورود با گوگل یا شمارهٔ موبایل</p>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-24 bg-white py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-black leading-snug text-navy sm:text-4xl">
                هر چیزی که دفتر روزانه لازم دارد
              </h2>
              <p className="mt-4 text-base leading-8 text-secondary">
                مالیمو فقط چیزهایی را دارد که در برنامهٔ موبایل واقعاً کار می‌کنند؛ همان قوانین در وب هم رعایت می‌شود.
              </p>
            </div>

            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-navy/10 bg-navy/10 lg:grid-cols-12">
              {FEATURES.map((feature) => (
                <article
                  key={feature.title}
                  className={`bg-white p-7 ${feature.span} ${feature.span === 'lg:col-span-5' ? 'lg:border-r lg:border-navy/10' : ''}`}
                >
                  <h3 className="text-lg font-black text-navy">{feature.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-secondary">{feature.body}</p>
                </article>
              ))}
            </div>

            <div className="mt-8 rounded-2xl border border-primary/20 bg-primary/5 p-7">
              <h3 className="text-lg font-black text-navy">ورودی‌های واقعی کسب‌وکار</h3>
              <p className="mt-2 text-sm leading-7 text-secondary">
                همان ساختار دفتر کسب‌وکار شما، بدون تغییر در وب و موبایل:
              </p>
              <ul className="mt-5 flex flex-wrap gap-2.5">
                {FIELD_CHIPS.map((field) => (
                  <li
                    key={field}
                    className="rounded-lg border border-primary/20 bg-white px-3.5 py-2 text-xs font-bold text-navy"
                  >
                    {field}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-24 border-y border-navy/10 bg-primary/5 py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="text-3xl font-black leading-snug text-navy sm:text-4xl">
              سه قدم تا دفتر مرتب
            </h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3">
              {STEPS.map((step) => (
                <li key={step.number} className="border-r-2 border-primary pr-5">
                  <span className="tnum block text-5xl font-black text-primary" aria-hidden>
                    {step.number}
                  </span>
                  <h3 className="mt-4 text-lg font-black text-navy">{step.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-secondary">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Cloud vs guest */}
        <section id="sync" className="scroll-mt-24 bg-white py-20">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 sm:px-8 lg:grid-cols-2">
            <article className="rounded-2xl bg-navy p-8 text-white">
              <p className="text-xs font-bold text-white/60">برای حساب‌های کاربری</p>
              <h2 className="mt-3 text-2xl font-black leading-snug">
                یک حساب، روی گوشی و وب
              </h2>
              <p className="mt-4 text-sm leading-8 text-white/75">
                با گوگل یا شمارهٔ موبایل وارد شوید. اطلاعات مالی فقط در پایگاه دادهٔ ابری مالیمو ذخیره می‌شود و روی دستگاه نمی‌ماند. اگر در گوشی تغییری بدهید، در وب هم به‌روز می‌شود.
              </p>
              <ul className="mt-6 space-y-3 text-sm leading-7 text-white/85">
                <li className="flex gap-3">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  ثبت و ویرایش در حالت حساب کاربری به اینترنت نیاز دارد.
                </li>
                <li className="flex gap-3">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  اگر اینترنت قطع شود، حالت آفلاین اعلام می‌شود و اطلاعات جای دیگری ذخیره نمی‌شود.
                </li>
                <li className="flex gap-3">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  هر حساب فقط به اطلاعات خودش دسترسی دارد.
                </li>
              </ul>
              <Link
                href="/login"
                className="mt-8 inline-flex min-h-11 items-center rounded-xl bg-primary px-6 text-sm font-bold text-white transition-colors hover:bg-deep"
              >
                ورود به حساب
              </Link>
            </article>

            <article className="rounded-2xl border border-navy/15 p-8">
              <p className="text-xs font-bold text-secondary">فقط در برنامهٔ موبایل</p>
              <h2 className="mt-3 text-2xl font-black leading-snug text-navy">
                حالت مهمان، بدون ثبت‌نام
              </h2>
              <p className="mt-4 text-sm leading-8 text-secondary">
                می‌توانید بدون ساختن حساب از مالیمو استفاده کنید. اطلاعات مهمان روی همان گوشی ذخیره می‌شود و بدون اینترنت هم کار می‌کند.
              </p>
              <div className="mt-6 rounded-xl border border-primary/25 bg-primary/5 p-5">
                <p className="text-sm font-black text-navy">هشدار مهم</p>
                <p className="mt-2 text-sm leading-7 text-secondary">
                  اطلاعات مهمان فقط روی همین دستگاه است. اگر دستگاه را گم کنید، حافظهٔ برنامه پاک شود یا برنامه را حذف کنید، این اطلاعات قابل بازیابی نیست.
                </p>
              </div>
              <p className="mt-6 text-sm leading-7 text-secondary">
                هر وقت خواستید، در برنامه وارد حساب خود شوید و با تأیید خودتان اطلاعات مهمان به حساب ابری منتقل می‌شود.
              </p>
            </article>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 border-t border-navy/10 bg-white py-20">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <h2 className="text-3xl font-black leading-snug text-navy sm:text-4xl">
              پرسش‌های پرتکرار
            </h2>
            <div className="mt-10 divide-y divide-navy/10 border-y border-navy/10">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-bold text-navy">
                    {faq.question}
                    <span
                      aria-hidden
                      className="text-xl font-normal text-primary transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-8 text-secondary">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="bg-primary">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-14 sm:px-8 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-black leading-snug text-white sm:text-3xl">
                امروز را ثبت کنید، بقیه‌اش با مالیمو
              </h2>
              <p className="mt-3 text-sm text-white/80">
                در وب وارد شوید یا برنامهٔ موبایل را با حالت مهمان شروع کنید.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex min-h-12 items-center rounded-xl bg-white px-7 text-sm font-black text-primary transition-colors hover:bg-primary/10"
            >
              شروع در وب
            </Link>
          </div>
        </section>
      </main>

      <footer className="no-print border-t border-navy/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-8 text-xs text-secondary sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <span>مالیمو — پلتفرم مدیریت مالی کسب‌وکار</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-primary">ورود</Link>
            <Link href="/login#policy" className="hover:text-primary">سیاست نگهداری حساب</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
