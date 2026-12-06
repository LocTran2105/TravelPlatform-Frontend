import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  FileCheck2,
  FileText,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
} from 'lucide-react';
import { getStoredUser, normalizeRole } from '../../utils/auth.jsx';
import { withRedirect } from '../../utils/redirect';
import SiteHeader from '../../components/site/SiteHeader';
import { t, withLabels } from '../../i18n';

// Trang giới thiệu CÔNG KHAI cho đơn vị kinh doanh muốn trở thành đối tác.
// Ai cũng xem được; việc lọc đơn vị hợp lệ (mã số thuế, giấy phép, địa chỉ) nằm ở khâu Admin xét duyệt.
const APPLICATION_PATH = '/partner-application';

const REQUIREMENTS = withLabels([
  { id: 'tax', icon: FileText },
  { id: 'legal', icon: Building2 },
  { id: 'address', icon: MapPin },
  { id: 'contact', icon: Phone },
], 'partner.become.req', 'id', ['text']);

const BENEFITS = withLabels([
  { id: 'verified', icon: BadgeCheck },
  { id: 'map', icon: MapPin },
  { id: 'manage', icon: CalendarClock },
], 'partner.become.benefit', 'id', ['text']);

const STEPS = withLabels([{ id: 'login' }, { id: 'apply' }, { id: 'verify' }, { id: 'places' }], 'partner.become.step', 'id', ['text']);

// Nút hành động chính thay đổi theo trạng thái đăng nhập và vai trò hiện tại.
function getPrimaryAction(user) {
  if (!user || !localStorage.getItem('token')) {
    return {
      to: withRedirect('/login', APPLICATION_PATH),
      label: t('partner.become.action.login'),
      secondary: { to: withRedirect('/register', APPLICATION_PATH), label: t('partner.become.action.register') },
    };
  }
  const role = normalizeRole(user.role);
  if (role === 'ROLE_PARTNER') {
    return { to: '/partner', label: t('partner.become.action.portal'), note: t('partner.become.action.alreadyPartner') };
  }
  if (role === 'ROLE_ADMIN') {
    return { to: '/admin/applications', label: t('partner.become.action.reviewApps'), note: t('partner.become.action.isAdmin') };
  }
  return { to: APPLICATION_PATH, label: t('partner.become.action.apply') };
}

export default function BecomePartner() {
  const user = getStoredUser();
  const action = getPrimaryAction(user);

  return (
    <div className="tp-site min-h-screen w-full antialiased">
      <SiteHeader />

      {/* Hero */}
      <section className="overflow-hidden bg-gradient-to-b from-orange-50 to-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_1fr] md:items-center md:py-20">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#FF5645] shadow-sm ring-1 ring-orange-100">
              <Sparkles className="h-3.5 w-3.5" /> {t('partner.become.kicker')}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {t('partner.become.heroTitle')}
              <span className="block text-[#FF5645]">{t('partner.become.heroAccent')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              {t('partner.become.heroText')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={action.to}
                className="tp-btn-primary px-6 py-3 text-sm"
              >
                {action.label} <ArrowRight className="h-4 w-4" />
              </Link>
              {action.secondary && (
                <Link to={action.secondary.to} className="text-sm font-semibold text-slate-600 hover:text-slate-900">
                  {action.secondary.label}
                </Link>
              )}
            </div>
            {action.note && <p className="mt-3 text-sm text-slate-500">{action.note}</p>}

            <p className="mt-6 flex items-start gap-2 text-sm text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {t('partner.become.taxOnly')}
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-sm" aria-hidden="true">
            <div className="absolute -inset-6 rounded-[2.5rem] bg-orange-200/40 blur-2xl" />
            <div className="relative rounded-3xl border border-slate-100 bg-white p-6 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5645]">
                  <Store className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-extrabold">{t('partner.become.demoName')}</p>
                  <p className="text-xs text-slate-500">{t('partner.become.demoMeta')}</p>
                </div>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                <BadgeCheck className="h-3.5 w-3.5" /> {t('partner.become.demoVerified')}
              </span>
              <div className="mt-4 space-y-2">
                <div className="h-2.5 w-full rounded-full bg-slate-100" />
                <div className="h-2.5 w-4/5 rounded-full bg-slate-100" />
                <div className="h-2.5 w-3/5 rounded-full bg-slate-100" />
              </div>
              <div className="mt-5 flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600">
                <MapPin className="h-4 w-4 text-[#FF5645]" /> {t('partner.become.demoAdded')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Điều kiện */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-extrabold sm:text-3xl">{t('partner.become.prepareTitle')}</h2>
        <p className="mt-2 text-slate-500">{t('partner.become.prepareText')}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {REQUIREMENTS.map(({ icon: Icon, label: title, text }) => (
            <div key={title} className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-50 text-slate-700">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t('partner.become.individualNote')}
        </p>
      </section>

      {/* Lợi ích */}
      <section className="bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t('partner.become.benefitsTitle')}</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, label: title, text }) => (
              <div key={title} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5645]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quy trình */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold sm:text-3xl">
          <FileCheck2 className="h-7 w-7 text-[#FF5645]" /> {t('partner.become.stepsTitle')}
        </h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.id} className="relative rounded-3xl border border-slate-100 p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-sm font-extrabold text-white">
                {index + 1}
              </span>
              <h3 className="mt-4 font-bold">{step.label}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 flex flex-col items-center gap-4 rounded-3xl bg-slate-900 px-6 py-10 text-center text-white">
          <UserRound className="h-8 w-8 text-orange-300" />
          <h3 className="text-2xl font-extrabold">{t('partner.become.readyTitle')}</h3>
          <p className="max-w-lg text-sm text-slate-300">
            {t('partner.become.readyText')}
          </p>
          <Link
            to={action.to}
            className="tp-btn-primary px-6 py-3 text-sm"
          >
            {action.label} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-100 px-6 py-10 text-center text-sm font-medium text-slate-400">
        {t('partner.become.footer')}
      </footer>
    </div>
  );
}