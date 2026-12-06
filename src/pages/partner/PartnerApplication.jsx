import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  Globe2,
  LoaderCircle,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
} from 'lucide-react';
import http, { getApiError } from '../../api/axiosClient';
import { getLocale, t } from '../../i18n';

// Khớp kiểm tra ở backend (PartnerApplicationService): 10 số, 10 số + "-3 số" (chi nhánh) hoặc 12 số.
const TAX_CODE_PATTERN = '[0-9]{10}(-[0-9]{3})?|[0-9]{12}';

// Bỏ khoảng trắng/dấu chấm người dùng hay gõ kèm trước khi kiểm tra định dạng.
const compact = (value) => value.replace(/[\s.]/g, '');

const EMPTY_FORM = {
  displayName: '',
  legalName: '',
  taxCode: '',
  contactPerson: '',
  contactEmail: '',
  contactPhone: '',
  businessAddress: '',
  description: '',
};

const unwrapList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.content)) return data.content;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  return data ? [data] : [];
};

function getStatus(status) {
  const value = String(status || '').toUpperCase();
  if (value === 'APPROVED') return { label: t('partner.app.status.APPROVED'), tone: 'success' };
  if (value === 'REJECTED') return { label: t('partner.app.status.REJECTED'), tone: 'danger' };
  if (['PENDING', 'PENDING_REVIEW', 'SUBMITTED'].includes(value)) {
    return { label: t('partner.app.status.PENDING'), tone: 'warning' };
  }
  return { label: status || t('partner.app.status.unknown'), tone: 'neutral' };
}

function formatDate(value) {
  if (!value) return t('partner.app.noInfo');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('partner.app.noInfo');
  return new Intl.DateTimeFormat(getLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function PartnerApplication() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadApplications = async () => {
    setLoading(true);
    try {
      const response = await http.get('/api/partner-applications/my-applications');
      setApplications(unwrapList(response.data));
    } catch (err) {
      // Một số Backend có thể trả 404 khi người dùng chưa từng gửi hồ sơ.
      if (err?.response?.status !== 404) {
        setError(getApiError(err, t('partner.app.loadFailed')));
      }
    } finally {
      setLoading(false);
    }
  };

  // Chỉ tải hồ sơ một lần khi trang được mở.
  useEffect(() => {
    Promise.resolve().then(() => loadApplications());
  }, []);

  const changeField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const normalizedStatus = (item) =>
    String(item.verificationStatus || item.status || '').toUpperCase();

  const hasPending = applications.some((item) =>
    ['PENDING', 'PENDING_REVIEW', 'SUBMITTED'].includes(normalizedStatus(item))
  );

  const isApproved = applications.some((item) => normalizedStatus(item) === 'APPROVED');

  // Admin đã duyệt: quyền ROLE_PARTNER có hiệu lực ngay ở backend (đọc từ DB mỗi request),
  // nhưng thông tin user lưu trong trình duyệt vẫn là Traveller -> cập nhật để vào được Partner Portal.
  useEffect(() => {
    if (!isApproved) return;
    try {
      const saved = JSON.parse(localStorage.getItem('user') || 'null');
      if (saved && saved.role !== 'ROLE_PARTNER') {
        localStorage.setItem('user', JSON.stringify({ ...saved, role: 'ROLE_PARTNER' }));
      }
    } catch {
      // localStorage hỏng: bỏ qua, người dùng đăng nhập lại là xong.
    }
  }, [isApproved]);

  const submitApplication = async (event) => {
    event.preventDefault();
    if (hasPending || isApproved) return;

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [key, value.trim() || null])
      );
      payload.taxCode = payload.taxCode ? compact(payload.taxCode) : null;
      payload.contactPhone = payload.contactPhone ? compact(payload.contactPhone) : null;

      await http.post('/api/partner-applications', payload);
      setSuccess(t('partner.app.submitted'));
      setForm(EMPTY_FORM);
      await loadApplications();
    } catch (err) {
      setError(getApiError(err, t('partner.app.submitFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="portal-page partner-application-page partner-application-refresh">
      <nav style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16, fontSize: 14, fontWeight: 600 }}>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#64748b' }}>
          <ArrowLeft size={16} /> {t('partner.app.home')}
        </Link>
        <Link to="/tro-thanh-doi-tac" style={{ color: '#64748b' }}>{t('partner.app.conditions')}</Link>
      </nav>
      <section className="partner-app-hero">
        <div className="partner-app-hero-copy">
          <div className="partner-app-kicker">
            <Sparkles size={15} /> TRAVEL PARTNER NETWORK
          </div>
          <h1>{t('partner.app.heroTitle')}<br /><span>{t('partner.app.heroAccent')}</span></h1>
          <p>{t('partner.app.heroText')}</p>
          <div className="partner-app-hero-points">
            <span><ShieldCheck size={16} /> {t('partner.app.pointVerified')}</span>
            <span><MapPin size={16} /> {t('partner.app.pointMap')}</span>
          </div>
        </div>
        <div className="partner-app-hero-art" aria-hidden="true">
          <div className="partner-app-art-glow" />
          <div className="partner-app-art-card partner-app-art-card-back">
            <div className="partner-app-art-mini-icon"><MapPin size={18} /></div>
            <span>{t('partner.app.artLocal')}</span>
            <strong>{t('partner.app.artExplore')}</strong>
            <div className="partner-app-art-lines"><i /><i /><i /></div>
          </div>
          <div className="partner-app-art-card partner-app-art-card-front">
            <div className="partner-app-art-main-icon"><Store size={29} /></div>
            <div>
              <strong>{t('partner.app.artPartner')}</strong>
              <span>{t('partner.app.artConnect')}</span>
            </div>
            <div className="partner-app-art-check"><BadgeCheck size={19} /></div>
          </div>
          <div className="partner-app-art-orbit partner-app-art-orbit-one" />
          <div className="partner-app-art-orbit partner-app-art-orbit-two" />
        </div>
      </section>

      {error && (
        <div className="partner-app-feedback is-error" role="alert">
          <span className="partner-app-feedback-icon">!</span>
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="partner-app-feedback is-success" role="status">
          <CheckCircle2 size={20} />
          <span>{success}</span>
        </div>
      )}

      {isApproved && (
        <div className="partner-app-feedback is-success" role="status">
          <CheckCircle2 size={20} />
          <span>
            {t('partner.app.approvedBefore')}{' '}
            <Link to="/partner" style={{ fontWeight: 700, textDecoration: 'underline' }}>{t('partner.app.approvedLink')}</Link>
            {' '}{t('partner.app.approvedAfter')}
          </span>
        </div>
      )}

      {hasPending && (
        <div className="partner-app-pending-banner">
          <div className="partner-app-pending-icon"><Clock3 size={21} /></div>
          <div>
            <strong>{t('partner.app.pendingTitle')}</strong>
            <p>{t('partner.app.pendingText')}</p>
          </div>
        </div>
      )}

      <div className="partner-app-layout">
        <section className="partner-app-form-card">
          <div className="partner-app-card-heading">
            <div className="partner-app-heading-icon"><FileText size={22} /></div>
            <div>
              <div className="partner-app-section-kicker">APPLICATION FORM</div>
              <h2>{t('partner.app.formTitle')}</h2>
              <p>{t('partner.app.formText')}</p>
            </div>
            <span className="partner-app-required-note"><i /> {t('partner.app.required')}</span>
          </div>

          <form onSubmit={submitApplication} className="partner-app-form">
            <div className="partner-app-form-section">
              <div className="partner-app-form-section-title">
                <span>01</span>
                <div>
                  <h3>{t('partner.app.s1Title')}</h3>
                  <p>{t('partner.app.s1Text')}</p>
                </div>
              </div>
              <div className="partner-app-fields">
                <label className="partner-app-field partner-app-field-full">
                  <span>{t('partner.app.displayName')} <b>*</b></span>
                  <input
                    name="displayName"
                    required
                    maxLength={255}
                    value={form.displayName}
                    onChange={changeField}
                    placeholder={t('partner.app.displayNamePh')}
                    autoComplete="organization"
                  />
                  <small>{t('partner.app.displayNameHint')}</small>
                </label>
                <label className="partner-app-field">
                  <span>{t('partner.app.legalName')} <b>*</b></span>
                  <input
                    name="legalName"
                    required
                    maxLength={255}
                    value={form.legalName}
                    onChange={changeField}
                    placeholder={t('partner.app.legalNamePh')}
                    autoComplete="organization"
                  />
                </label>
                <label className="partner-app-field">
                  <span>{t('partner.app.taxCode')} <b>*</b></span>
                  <input
                    name="taxCode"
                    required
                    maxLength={50}
                    inputMode="numeric"
                    value={form.taxCode}
                    onChange={(e) => setForm((f) => ({ ...f, taxCode: compact(e.target.value) }))}
                    pattern={TAX_CODE_PATTERN}
                    title={t('partner.app.taxCodeTitle')}
                    placeholder={t('partner.app.taxCodePh')}
                  />
                  <small>{t('partner.app.taxCodeHint')}</small>
                </label>
                <label className="partner-app-field partner-app-field-full">
                  <span>{t('partner.app.address')} <b>*</b></span>
                  <div className="partner-app-input-with-icon">
                    <MapPin size={18} />
                    <input
                      name="businessAddress"
                      required
                      maxLength={500}
                      value={form.businessAddress}
                      onChange={changeField}
                      placeholder={t('partner.app.addressPh')}
                      autoComplete="street-address"
                    />
                  </div>
                </label>
              </div>
            </div>

            <div className="partner-app-form-divider" />

            <div className="partner-app-form-section">
              <div className="partner-app-form-section-title">
                <span>02</span>
                <div>
                  <h3>{t('partner.app.s2Title')}</h3>
                  <p>{t('partner.app.s2Text')}</p>
                </div>
              </div>
              <div className="partner-app-fields">
                <label className="partner-app-field">
                  <span>{t('partner.app.contactPerson')} <b>*</b></span>
                  <div className="partner-app-input-with-icon">
                    <UserRound size={18} />
                    <input
                      name="contactPerson"
                      required
                      maxLength={150}
                      value={form.contactPerson}
                      onChange={changeField}
                      placeholder={t('partner.app.contactPersonPh')}
                      autoComplete="name"
                    />
                  </div>
                </label>
                <label className="partner-app-field">
                  <span>{t('partner.app.phone')} <b>*</b></span>
                  <input
                    name="contactPhone"
                    type="tel"
                    required
                    maxLength={20}
                    value={form.contactPhone}
                    onChange={changeField}
                    placeholder={t('partner.app.phonePh')}
                    autoComplete="tel"
                  />
                </label>
                <label className="partner-app-field partner-app-field-full">
                  <span>{t('partner.app.email')}</span>
                  <div className="partner-app-input-with-icon">
                    <Globe2 size={18} />
                    <input
                      type="email"
                      name="contactEmail"
                      maxLength={255}
                      value={form.contactEmail}
                      onChange={changeField}
                      placeholder="contact@example.com"
                      autoComplete="email"
                    />
                  </div>
                </label>
              </div>
            </div>

            <div className="partner-app-form-divider" />

            <div className="partner-app-form-section">
              <div className="partner-app-form-section-title">
                <span>03</span>
                <div>
                  <h3>{t('partner.app.s3Title')}</h3>
                  <p>{t('partner.app.s3Text')}</p>
                </div>
              </div>
              <label className="partner-app-field partner-app-field-full">
                <span>{t('partner.app.description')}</span>
                <textarea
                  name="description"
                  rows={5}
                  maxLength={2000}
                  value={form.description}
                  onChange={changeField}
                  placeholder={t('partner.app.descriptionPh')}
                />
                <small>{t('partner.app.chars', { count: form.description.length })}</small>
              </label>
            </div>

            <div className="partner-app-form-footnote">
              <ShieldCheck size={18} />
              <span>{t('partner.app.footnote')}</span>
            </div>

            <div className="partner-app-submit-row">
              <span className="partner-app-submit-caption">{t('partner.app.requiredNote')}</span>
              <button className="partner-app-submit-button" type="submit" disabled={submitting || hasPending || isApproved}>
                {submitting ? <LoaderCircle size={19} className="portal-spin" /> : <Send size={18} />}
                {submitting ? t('partner.app.sending') : isApproved ? t('partner.app.alreadyPartner') : hasPending ? t('partner.app.waiting') : t('partner.app.submit')}
                {!submitting && !hasPending && !isApproved && <ArrowRight size={18} />}
              </button>
            </div>
          </form>
        </section>

        <aside className="partner-app-aside">
          <section className="partner-app-aside-card partner-app-process-card">
            <div className="partner-app-aside-title">
              <div className="partner-app-aside-icon"><FileCheck2 size={20} /></div>
              <div><h3>{t('partner.app.processTitle')}</h3><p>{t('partner.app.processText')}</p></div>
            </div>
            <ol className="partner-app-process-list">
              <li>
                <span className="partner-app-process-number">1</span>
                <div><strong>{t('partner.app.p1')}</strong><p>{t('partner.app.p1Text')}</p></div>
              </li>
              <li>
                <span className="partner-app-process-number">2</span>
                <div><strong>{t('partner.app.p2')}</strong><p>{t('partner.app.p2Text')}</p></div>
              </li>
              <li>
                <span className="partner-app-process-number">3</span>
                <div><strong>{t('partner.app.p3')}</strong><p>{t('partner.app.p3Text')}</p></div>
              </li>
            </ol>
          </section>

          <section className="partner-app-aside-card partner-app-benefit-card">
            <div className="partner-app-benefit-icon"><Building2 size={21} /></div>
            <div className="partner-app-section-kicker">PARTNER WORKSPACE</div>
            <h3>{t('partner.app.benefitTitle')}</h3>
            <p>{t('partner.app.benefitText')}</p>
            <div className="partner-app-benefit-foot"><BadgeCheck size={17} /> {t('partner.app.benefitFoot')}</div>
          </section>
        </aside>
      </div>

      <section className="partner-app-history-card">
        <div className="partner-app-history-heading">
          <div className="partner-app-heading-icon"><Clock3 size={21} /></div>
          <div>
            <div className="partner-app-section-kicker">APPLICATION TRACKING</div>
            <h2>{t('partner.app.historyTitle')}</h2>
            <p>{t('partner.app.historyText')}</p>
          </div>
          <span className="partner-app-history-count">{t('partner.app.historyCount', { count: applications.length })}</span>
        </div>

        {loading ? (
          <div className="partner-app-history-state">
            <LoaderCircle size={23} className="portal-spin" />
            <span>{t('partner.app.historyLoading')}</span>
          </div>
        ) : applications.length === 0 ? (
          <div className="partner-app-history-empty">
            <div><FileText size={25} /></div>
            <strong>{t('partner.app.historyEmpty')}</strong>
            <p>{t('partner.app.historyEmptyText')}</p>
          </div>
        ) : (
          <div className="partner-app-history-list">
            {applications.map((item) => {
              const status = getStatus(item.verificationStatus || item.status);
              return (
                <article className="partner-app-history-item" key={item.id}>
                  <div className="partner-app-history-item-icon"><Building2 size={20} /></div>
                  <div className="partner-app-history-item-main">
                    <div className="partner-app-history-item-topline">
                      <strong>{item.displayName || item.legalName || t('partner.app.fallbackName')}</strong>
                      <span className={`partner-app-status ${status.tone}`}>{status.label}</span>
                    </div>
                    <span className="partner-app-history-date">{t('partner.app.sentAt', { date: formatDate(item.createdAt) })}</span>
                    <p>{item.adminNote || item.reviewNote || t('partner.app.noFeedback')}</p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}