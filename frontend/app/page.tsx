"use client";
// QUANTARA public site. Everything a buyer needs before signing in: suites, how it works, integrations, pricing,
// security & deployment, and the fast go-live promise. Layout is left-aligned and dense on purpose.
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import Icon from "@/components/Icon";
import Reveal from "@/components/Reveal";
import { INTEGRATIONS, PLANS, SECURITY, STEPS, SUITES, TAGLINE } from "@/lib/site";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";


export default function Landing() {
  const { lang } = useLang();
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* Hero */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="animate-rise text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">{tr(lang, "منصة ذكاء قرار للعمليات", "Decision intelligence for operations")}</div>
            <h1 style={{ animationDelay: "80ms" }} className="animate-rise mt-3 max-w-2xl text-[30px] font-bold leading-[1.15] tracking-tight text-ink sm:text-[36px] md:text-[44px]">{tr(lang, "خطط إنتاج وشراء وتوزيع مثبتة الأمثلية — من ملف الإكسل اللي عندك، وجاهزة للتشغيل من أول يوم.", "Proven-optimal production, procurement and distribution plans — from the spreadsheet you already have, live from day one.")}</h1>
            <p style={{ animationDelay: "160ms" }} className="animate-rise mt-5 max-w-2xl text-[16px] leading-7 text-ink2">{bi(lang, TAGLINE)} {tr(lang, "للشركات الصناعية الكبيرة وللشركات الناشئة على نفس المحرك، في السحابة أو داخل مركز بياناتك.", "For large manufacturers and startups on one engine, in the cloud or inside your own data centre.")}</p>
            <div style={{ animationDelay: "240ms" }} className="animate-rise mt-7 flex flex-wrap gap-3">
              <Link href="/login?next=/app" className="rounded bg-accent px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-cyanDark">{tr(lang, "ارفع ملف واستلم خطة — مجاناً", "Upload a sheet, get a plan — free")}</Link>
              <Link href="/pricing" className="rounded border border-line px-5 py-2.5 text-[14px] font-semibold text-ink hover:bg-canvas">{tr(lang, "شوف الأسعار", "See pricing")}</Link>
            </div>
            <dl style={{ animationDelay: "320ms" }} className="animate-rise mt-10 grid max-w-2xl grid-cols-2 gap-6 border-t border-line pt-6 text-[13px] text-ink2 sm:grid-cols-4">
              {[["1", tr(lang, "يوم للتشغيل الكامل", "day to go live")], ["< 1", tr(lang, "يوم لأول خطة من إكسل", "day to a first plan from Excel")], ["32", tr(lang, "نموذج قرار جاهز", "decision models ready")], ["50", tr(lang, "سيناريو what-if بضغطة واحدة", "what-if scenarios in one click")]].map(([v, l]) => <div key={l}><dt className="num text-[26px] font-bold text-ink">{v}</dt><dd>{l}</dd></div>)}
            </dl>
          </div>
          {/* Product frame: a static, honest depiction of the results screen */}
          <div className="lg:col-span-5">
            <div style={{ animationDelay: "200ms" }} className="animate-rise rounded border border-line bg-canvas p-1 shadow-lift">
              <div className="flex items-center gap-1.5 border-b border-line px-3 py-2 text-[11px] text-ink3"><span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" /><span className="ms-2">app.quantara — {tr(lang, "نتائج التحسين", "Optimization results")}</span></div>
              <div className="space-y-3 bg-white p-4 text-[12.5px]">
                <div className="flex items-center justify-between"><b className="text-[13.5px]">{tr(lang, "خطة الأسبوع 51 — مصنع الصلب", "Week 51 plan — Steel plant")}</b><span className="rounded bg-accentSoft px-2 py-0.5 text-[11px] font-semibold text-accent">OPTIMAL · gap 0.00%</span></div>
                <div className="grid grid-cols-3 gap-2">{[[tr(lang, "الربح", "Profit"), "71,181"], [tr(lang, "الميزانية المستخدمة", "Budget used"), "92.4%"], [tr(lang, "تلبية الطلب", "Fill rate"), "96.8%"]].map(([l, v]) => <div key={l} className="rounded border border-line p-2"><div className="text-[11px] text-ink3">{l}</div><div className="num text-[16px] font-bold">{v}</div></div>)}</div>
                <table className="w-full"><thead><tr className="text-[11px] uppercase text-ink3"><th className="pb-1 text-start">{tr(lang, "القيد", "Constraint")}</th><th className="pb-1 text-end">{tr(lang, "الفائض", "slack")}</th><th className="pb-1 text-end"></th></tr></thead>
                  <tbody>{[["resource[MELT]", "0.0", "binding"], ["capacity[ROLL2]", "0.0", "binding"], ["budget", "38,000", ""], ["purchase[SCRAP]", "120 t", ""]].map(([c, s, b]) => <tr key={c} className="border-t border-line"><td className="py-1 font-mono text-[11.5px]">{c}</td><td className="num py-1 text-end">{s}</td><td className="py-1 text-end">{b && <span className="rounded bg-amberSoft px-1.5 text-[10.5px] font-semibold text-amber">{b}</span>}</td></tr>)}</tbody></table>
                <div className="rounded border border-line bg-canvas p-3 leading-5 text-ink2"><b className="text-ink">{tr(lang, "شرح المساعد:", "Assistant:")}</b> {tr(lang, "ورشة الصهر مستهلكة بالكامل وهي اللي بتحدّ الخطة؛ وردية إضافية عليها تساوي +4,900 ربح حسب سيناريو machine_shift_MELT. الحديد المسلّح 12مم اتفضّل على 16مم لأن هامشه لكل طن صهر أعلى.", "The melt shop is fully used and is what limits the plan; an extra shift there is worth +4,900 profit per the machine_shift_MELT scenario. Rebar 12 mm was preferred over 16 mm because its margin per ton of melt is higher.")}</div>
              </div>
            </div>
            <p className="mt-2 text-[11.5px] text-ink3">{tr(lang, "لقطة من المنتج الفعلي على بيانات اصطناعية موثقة — الأرقام من تشغيل حقيقي للمحرك.", "From the actual product on documented synthetic data — numbers from a real engine run.")}</p>
          </div>
        </div>
      </section>

      {/* Suites */}
      <section id="suites" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
          <Reveal className="max-w-2xl"><h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "حزمة لكل عملية", "A suite for every operation")}</h2><p className="mt-2 text-ink2">{tr(lang, "نفس محرك بحوث العمليات، بمصطلحات صناعتك وقراراتها. كل مساحة عمل جاهزة داخل كل مصنع.", "One operations-research engine, in the vocabulary and decisions of your business. Every workspace is ready inside every plant.")}</p></Reveal>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{SUITES.map(s => {
            return <article key={s.id} className="lift flex flex-col rounded border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3"><h3 className="text-[17px] font-bold">{bi(lang, s.name)}</h3><span className="rounded bg-accentSoft px-2 py-0.5 text-[11px] font-semibold text-accent">{tr(lang, "مساحة عمل", "Workspace")}</span></div>
              <p className="mt-2 text-[13.5px] leading-6 text-ink2">{bi(lang, s.blurb)}</p>
              <ul className="mt-3 space-y-1 text-[13px]">{s.decisions.map((d, i) => <li key={i} className="flex gap-2"><Icon name="check" size={14} className="mt-1 shrink-0 text-accent" />{bi(lang, d)}</li>)}</ul>
              
            </article>; })}</div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
          <Reveal><h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "إزاي بيشتغل", "How it works")}</h2></Reveal>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 md:grid-cols-4">{STEPS.map((s, i) => <Reveal as="li" key={i} delay={i * 90} className="border-s-2 border-accent ps-4"><div className="num text-[12px] font-semibold text-accent">0{i + 1}</div><h3 className="mt-1 text-[15px] font-bold">{bi(lang, s.title)}</h3><p className="mt-1 text-[13.5px] leading-6 text-ink2">{bi(lang, s.text)}</p></Reveal>)}</ol>
          <div className="mt-10 grid gap-4 rounded border border-line bg-canvas p-5 md:grid-cols-3">
            <div><div className="text-[12px] font-semibold uppercase tracking-wide text-ink3">{tr(lang, "الذكاء الاصطناعي بيعمل إيه", "What the AI does")}</div><p className="mt-1 text-[13.5px] leading-6">{tr(lang, "بيفهم كلامك بالعربي أو الإنجليزي، بيبني الجداول، بيسأل عن الناقص بس، وبعد الحل بيشرح النتيجة للمدير: حصل إيه، بناءً على إيه، وتعمل إيه.", "Understands your words in Arabic or English, builds the tables, asks only for what is missing, and after the solve explains the result to the manager: what happened, based on what, and what to do.")}</p></div>
            <div><div className="text-[12px] font-semibold uppercase tracking-wide text-ink3">{tr(lang, "اللي ما بيعملوش", "What it never does")}</div><p className="mt-1 text-[13.5px] leading-6">{tr(lang, "ما بيخترعش رقم، ما بيحلش النموذج، وما بيقررش. الحل من محرك QUANTARA بيحل، والتحقق من مدقّق مستقل، والقرار ليك.", "It never invents a number, never solves the model and never decides. the QUANTARA engine solves, an independent validator checks, you decide.")}</p></div>
            <div><div className="text-[12px] font-semibold uppercase tracking-wide text-ink3">{tr(lang, "السيناريوهات", "Scenarios")}</div><p className="mt-1 text-[13.5px] leading-6">{tr(lang, "مكتبة جاهزة من بيانات مصنعك: ميزانية ±، كل ماكينة واقفة أو بوردية زيادة، مورد تاني لكل خامة، طلب وأسعار ±، سياسات الطلب، واختبارات ضغط مركّبة — كلها خطط محلولة تتقارن في جدول واحد.", "A library generated from your own plant: budget ±, every machine down or on an extra shift, a second supplier per material, demand and price ±, demand policies and combined stress tests — all solved plans, compared in one table.")}</p></div>
          </div>
        </div>
      </section>

      {/* Integrations & go-live */}
      <section id="integrations" className="border-b border-line bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-14 lg:grid-cols-2">
          <Reveal>
            <h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "بيتكامل مع اللي عندك", "Integrates with what you have")}</h2>
            <p className="mt-2 text-ink2">{tr(lang, "واجهة الإدخال الوحيدة هي 11 جدول قياسي. أي حاجة تقدر تملاهم هي موصّل — ملف، تصدير مجدول، API، أو موصّل ERP أصلي. مفيش مشروع تكامل 3 شهور.", "The only ingestion interface is 11 canonical tables. Anything that can fill them is a connector — a file, a scheduled export, an API call, or a native ERP connector. No three-month integration project.")}</p>
            <table className="mt-6 w-full text-[13px]"><tbody>{INTEGRATIONS.map(i => <tr key={i.name} className="border-t border-line"><td className="py-2 font-semibold">{i.name}</td><td className="py-2 text-ink2">{bi(lang, i.note)}</td></tr>)}</tbody></table>
            <p className="mt-3 text-[12px] text-ink3">{tr(lang, "موصّلات ERP الأصلية بتحتاج بيانات اعتماد API من نظامك (مستخدم تكامل + مفتاح/رمز). بنوفر دليل إعداد لكل نظام.", "Native ERP connectors need API credentials from your system (an integration user + key/token). A setup guide is provided for each.")}</p>
          </Reveal>
          <Reveal delay={120}>
            <h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "تشغيل من أول يوم", "Live from day one")}</h2>
            <p className="mt-2 text-ink2">{tr(lang, "المنافسون بيحتاجوا حوالي 3 شهور. عندنا المسار كده:", "Incumbents quote about three months. Here the path is:")}</p>
            <ol className="mt-6 space-y-3 text-[13.5px]">{[[tr(lang, "اليوم 1", "Day 1"), tr(lang, "ارفع ملف الإكسل أو اربط نظامك؛ اكتشاف البيانات يتعرف على الجداول والقيود؛ أول خطة محلولة ومشروحة", "Upload your spreadsheet or connect your system; data discovery recognises tables and constraints; first solved and explained plan")], [tr(lang, "الأسبوع 1", "Week 1"), tr(lang, "مساحات العمل الخمس جاهزة؛ مكتبة السيناريوهات؛ موصّل ERP لو مطلوب", "All five workspaces in use; scenario library; ERP connector if needed")], [tr(lang, "مستمر", "Ongoing"), tr(lang, "خطة كل فترة بضغطة؛ what-if فوري؛ شرح تلقائي بلغتك", "A plan every period in one click; instant what-if; automatic explanation in your language")]].map(([w, t]) => <li key={w} className="flex gap-3"><span className="num w-20 shrink-0 font-semibold text-accent">{w}</span><span className="text-ink2">{t}</span></li>)}</ol>
          </Reveal>
        </div>
      </section>

      {/* Pricing summary */}
      <section id="pricing" className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
          <Reveal className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "أسعار معلنة", "Public pricing")}</h2><p className="mt-2 text-ink2">{tr(lang, "مفيش «اطلب عرض سعر» للـ SME. الشركات الكبيرة ليها رخصة on-premise ومهندس مخصص.", "No quote-only sales for SMEs. Enterprises get an on-premise licence and a named engineer.")}</p></div><Link href="/pricing" className="text-[13.5px] font-semibold text-accent hover:underline">{tr(lang, "تفاصيل الخطط", "Plan details")}</Link></Reveal>
          <div className="mt-8 grid gap-4 md:grid-cols-3">{PLANS.map(p => <div key={p.id} className={`lift rounded border bg-white p-5 ${p.highlight ? "border-accent" : "border-line"}`}>
            <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{p.name}</h3>{p.highlight && <span className="rounded bg-accentSoft px-2 py-0.5 text-[11px] font-semibold text-accent">{tr(lang, "الأكثر اختياراً", "Most chosen")}</span>}</div>
            <div className="num mt-3 text-[28px] font-bold">{bi(lang, p.price)}</div><div className="text-[12.5px] text-ink3">{bi(lang, p.unit)}</div>
            <p className="mt-2 text-[13px] text-ink2">{bi(lang, p.for)}</p>
            <ul className="mt-4 space-y-1.5 text-[13px]">{p.features.map((f, i) => <li key={i} className="flex gap-2"><Icon name="check" size={14} className="mt-1 shrink-0 text-accent" />{bi(lang, f)}</li>)}</ul>
            <Link href={p.id === "enterprise" ? "mailto:hello@quantara.example" : "/login?next=/app"} className={`mt-5 block rounded px-4 py-2 text-center text-[13.5px] font-semibold ${p.highlight ? "bg-accent text-white hover:bg-cyanDark" : "border border-line hover:bg-canvas"}`}>{bi(lang, p.cta)}</Link>
          </div>)}</div>
          <p className="mt-4 text-[12px] text-ink3">{tr(lang, "الأسعار بالدولار الأمريكي، بدون ضرائب. الاشتراك السنوي بخصم 15%.", "Prices in USD, excluding taxes. Annual billing: 15% off.")}</p>
        </div>
      </section>

      {/* Security & deployment */}
      <section id="security" className="bg-navy text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-14 lg:grid-cols-2">
          <Reveal><h2 className="text-[26px] font-bold tracking-tight">{tr(lang, "الأمان والنشر", "Security & deployment")}</h2>
            <ul className="mt-6 space-y-3 text-[13.5px] leading-6 text-white/85">{SECURITY.map((s, i) => <li key={i} className="flex gap-3"><Icon name="check" size={14} className="mt-1.5 shrink-0 text-cyan" />{bi(lang, s)}</li>)}</ul></Reveal>
          <Reveal delay={120} className="rounded border border-white/15 p-5">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-white/60">{tr(lang, "خيارات النشر", "Deployment options")}</div>
            <table className="mt-3 w-full text-[13px]"><tbody>
              {[[tr(lang, "سحابة مُدارة", "Managed cloud"), tr(lang, "مستأجر خاص لكل عميل، نسخ احتياطي يومي، تحديثات أسبوعية", "Dedicated tenant per customer, daily backups, weekly updates")], [tr(lang, "On-premise", "On-premise"), tr(lang, "داخل مركز بياناتك وعلى قاعدة بياناتك، نفس النسخة السحابية", "Inside your data centre, on your database, same version as the cloud")], [tr(lang, "هجين", "Hybrid"), tr(lang, "المحرك داخلي والواجهة سحابية — للعملاء اللي البيانات لازم تفضل محلية", "Engine on-premise, UI in the cloud — for data-residency customers")]].map(([k, v]) => <tr key={k} className="border-t border-white/15"><td className="py-2.5 pe-3 font-semibold">{k}</td><td className="py-2.5 text-white/80">{v}</td></tr>)}
            </tbody></table>
            <Link href="/login?next=/app" className="mt-6 inline-block rounded bg-white px-4 py-2 text-[13.5px] font-semibold text-navy hover:bg-white/90">{tr(lang, "ادخل على المنصة", "Open the platform")}</Link>
          </Reveal>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
