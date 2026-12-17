import type { Metadata } from 'next';
import Image from 'next/image';
import {
  ArrowLeftRight, ArrowRight, Boxes, ChartLine, Check, FileDown, FileSignature, Gift, Landmark, Layers, MonitorSmartphone, ScanBarcode,
  ShieldCheck, ShoppingBasket, Sparkles, Store,
} from 'lucide-react';
import { Pricing } from './Pricing';
import { RequestForm } from './RequestForm';
import billing from './billing.png';
import dashboard from './dashboard.png';

export const metadata: Metadata = {
  title: 'PeekERP | Billing, stock and accounts for shops with many branches',
  description:
    'Billing, quotations, stock, purchases and accounts in one system, with an assistant that answers in English, Tamil and Sinhala. Ask for a demo.',
};

const AREAS = [
  {
    icon: ScanBarcode,
    title: 'At the counter',
    points: [
      'Bill by barcode, code or name, with a second screen for the customer',
      'See what other customers buy with it and add it with one press',
      'Take cash, bank, cheque or credit',
      'Print on 80 mm rolls or A4, and turn a quotation into a bill',
    ],
  },
  {
    icon: Boxes,
    title: 'In the store room',
    points: [
      'Stock by branch and batch, with expiry dates',
      'Know what is running low before the shelf is empty',
      'Purchase orders, goods received and returns to suppliers',
      'Products, prices and suppliers in one list',
    ],
  },
  {
    icon: Landmark,
    title: 'In the office',
    points: [
      'Cash, bank accounts and cheques that follow every bill',
      'Who owes you and whom you owe, open credits first',
      'Profit, sales and stock reports by branch and period',
      'Customers with their history and loyalty points',
    ],
  },
];

const FUNCTIONS = [
  { icon: Store, name: 'Many businesses and branches', text: 'Run them from one login and switch between them at the top of the screen.' },
  { icon: FileSignature, name: 'Quotations', text: 'Print an offer with your authorised signature and make the bill from it later.' },
  { icon: MonitorSmartphone, name: 'Customer display', text: 'A second screen shows the bill, and your promotions when the counter is free.' },
  { icon: ArrowLeftRight, name: 'Transfers and adjustments', text: 'Move stock between branches and correct it after a count. Every movement is recorded.' },
  { icon: Gift, name: 'Loyalty points', text: 'Customers collect points with each bill and pay with them next time.' },
  { icon: ChartLine, name: 'Analytics and forecast', text: 'Sales, profit, busy hours and slow products, with a look at what comes next. Not in Starter.' },
  { icon: ShoppingBasket, name: 'Bought together', text: 'Find out which products sell as a pair, and place or offer them together.' },
  { icon: FileDown, name: 'Reports to take away', text: 'Save your reports as PDF or CSV for your accountant or the bank.' },
  { icon: ShieldCheck, name: 'Roles and permissions', text: 'Cashier, stock keeper, accountant or manager: each sees only what the job needs.' },
];

const QUESTIONS = [
  { lang: 'en', text: 'Which branch is doing best this month?', note: 'English' },
  { lang: 'ta', text: 'எந்தப் பொருட்கள் குறைந்து வருகின்றன?', note: 'Tamil: which products are running low?' },
  { lang: 'si', text: 'මේ මාසේ විකුණුම් කොහොමද?', note: 'Sinhala: how are sales this month?' },
];

const QUESTIONS_ANSWERS = [
  {
    q: 'Can I use it for more than one branch?',
    a: 'Yes. Every branch has its own stock, bills and cash. You see all branches together, and each member of staff sees only the branches you allow.',
  },
  {
    q: 'What happens after I ask for a demo?',
    a: 'We contact you by phone or email, agree on a time and show you the system with the example data of a supermarket.',
  },
  {
    q: 'What is the difference between a demo and the application?',
    a: 'A demo is a guided look. If you request the application, we talk about your branches, staff and products and set it up for your business.',
  },
  {
    q: 'Do I need to pay for the AI assistant separately?',
    a: 'No. Every plan includes a monthly amount of use. When it is used up, the rest of the system keeps working.',
  },
  {
    q: 'How do I pay?',
    a: 'By the month or by the year. You transfer the money and upload the receipt in the system, and the plan starts as soon as we have checked it.',
  },
  {
    q: 'What happens if I pay late?',
    a: 'We remind the owner before the last paid day. After it, everything works for 7 more days. Then nobody can sign in until the subscription is renewed, and your data stays.',
  },
];

const button =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

function Brand() {
  return (
    <a href="#top" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Layers className="h-5 w-5" />
      </span>
      <span className="font-display text-lg font-bold tracking-tight">PeekERP</span>
    </a>
  );
}

export default function WelcomePage() {
  return (
    // Always light: visitors have not chosen a theme
    <div id="top" className="light min-h-screen overflow-x-clip bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <nav aria-label="Main" className="hidden gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a className="hover:text-foreground" href="#features">What it does</a>
            <a className="hover:text-foreground" href="#functions">Functions</a>
            <a className="hover:text-foreground" href="#assistant">Assistant</a>
            <a className="hover:text-foreground" href="#pricing">Pricing</a>
            <a className="hover:text-foreground" href="#questions">Questions</a>
          </nav>
          <div className="flex items-center gap-2">
            {/* Plain links: the middleware must decide about the page each time */}
            { }
            <a href="/login" className={`${button} h-10 border border-border bg-card px-4 hover:bg-muted`}>Login</a>
            <a href="#demo" className={`${button} h-10 bg-primary px-4 text-primary-foreground hover:bg-primary/90 max-sm:hidden`}>Ask for a demo</a>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 md:pt-20">
          <div className="max-w-3xl">
            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-balance sm:text-6xl">
              Every branch, every bill, one clear picture.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              PeekERP runs the counter, the store room and the accounts of your shops in one system. Ask it how business is going, in English, Tamil or Sinhala.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#demo" className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
                Ask for a demo <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#application" className={`${button} border border-border bg-card hover:bg-muted`}>Request the application</a>
            </div>
          </div>
          <div className="mt-12 overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card shadow-2xl shadow-primary/10 md:mt-16">
            <Image src={dashboard} alt="Dashboard with revenue, orders, customers and stock alerts of all branches" priority sizes="(min-width: 1152px) 1104px, 100vw" className="h-auto w-full" />
          </div>
        </section>

        <section id="features" className="scroll-mt-16 border-t border-border bg-card py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">
              One sale updates the stock, the cash and the reports
            </h2>
            <p className="mt-4 max-w-2xl text-muted-foreground">Nobody types the same thing twice. Each person works on their own screens, and the figures agree.</p>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {AREAS.map(({ icon: Icon, title, points }) => (
                <div key={title} className="border-t-2 border-foreground pt-5">
                  <h3 className="flex items-center gap-2.5 font-display text-xl font-bold"><Icon className="h-5 w-5 text-primary" /> {title}</h3>
                  <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
                    {points.map((p) => (
                      <li key={p} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-primary" /> {p}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-16 overflow-hidden rounded-2xl border border-border shadow-xl shadow-primary/5">
              <Image src={billing} alt="Billing screen with two items and suggested products" sizes="(min-width: 1152px) 1104px, 100vw" className="h-auto w-full" />
            </div>
          </div>
        </section>

        <section id="functions" className="scroll-mt-16 bg-[#17203a] py-20 text-white md:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">Everything a shop needs is already inside</h2>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">Start with billing and stock. The rest is there when you want it.</p>
            <dl className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {FUNCTIONS.map(({ icon: Icon, name, text }) => (
                <div key={name} className="border-t border-white/20 pt-5">
                  <dt className="flex items-center gap-2.5 font-display text-lg font-bold"><Icon className="h-5 w-5 text-[#f7b733]" /> {name}</dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-white/75">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="assistant" className="scroll-mt-16 py-20 md:py-28">
          <div className="mx-auto grid max-w-6xl gap-14 px-4 sm:px-6 md:grid-cols-2">
            <div>
              <h2 className="flex items-start gap-3 font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">Ask your shop a question</h2>
              <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                Peek Intelligence reads your own sales, stock and accounts. The system calculates the figures, the assistant explains them. If it cannot find something, it says so.
              </p>
              <p className="mt-5 flex gap-3 text-[15px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                It can prepare a purchase order for what is running low. Nothing is ordered until a person with the right to do so approves it.
              </p>
            </div>
            <ul className="space-y-4">
              {QUESTIONS.map((q) => (
                <li key={q.lang} className="rounded-2xl rounded-br-md border border-border bg-card px-5 py-4 shadow-sm odd:md:mr-8 even:md:ml-8">
                  <p lang={q.lang} className="flex gap-3 text-lg font-semibold leading-snug"><Sparkles className="mt-1 h-4 w-4 shrink-0 text-primary" /> {q.text}</p>
                  <p className="mt-1 pl-7 text-sm text-muted-foreground">{q.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Pricing />

        <section id="questions" className="scroll-mt-16 border-t border-border bg-card py-20 md:py-28">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Good to know</h2>
            <div className="mt-8 divide-y divide-border border-y border-border">
              {QUESTIONS_ANSWERS.map(({ q, a }) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <span aria-hidden className="text-xl leading-none text-primary transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <RequestForm />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <Brand />
          <p>The shop and the figures on this page are examples.</p>
          { }
          <a href="/login" className="font-semibold text-foreground hover:underline">Login</a>
        </div>
      </footer>
    </div>
  );
}
