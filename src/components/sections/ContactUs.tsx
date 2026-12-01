import { useState, FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone, Mail, MapPin, Send, MessageSquare, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import SearchableSelect from '../SearchableSelect';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';

export default function ContactUs() {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    email: '',
    subject: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Client-side validation
    const nameTrim = formData.name.trim();
    if (!nameTrim || nameTrim.length < 2) {
      setErrorMessage("Please enter your full name (at least 2 characters).");
      return;
    }

    const sanitizedMobile = sanitizeMobileInput(formData.mobile);
    if (!isValidIndianMobile(sanitizedMobile)) {
      setErrorMessage("Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.");
      return;
    }

    if (formData.email && formData.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        setErrorMessage("Please enter a valid email address or leave it blank.");
        return;
      }
    }

    const subjectTrim = (formData.subject || t('contact.subjectGeneral', 'General Inquiry')).trim();
    const messageTrim = formData.message.trim();
    if (!messageTrim || messageTrim.length < 5) {
      setErrorMessage("Please write a message of at least 5 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameTrim,
          mobile: sanitizedMobile,
          email: formData.email.trim() || undefined,
          subject: subjectTrim,
          message: messageTrim
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.message || "Failed to submit inquiry. Please try again.");
        return;
      }

      setSuccessMessage(data.message || "Your message has been received successfully. Our team will contact you shortly.");
      setFormData({
        name: '',
        mobile: '',
        email: '',
        subject: '',
        message: ''
      });
    } catch (err: any) {
      console.error("Contact form error:", err);
      setErrorMessage("Unable to connect to the server. Please check your internet connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="contact" className="py-20 lg:py-28 bg-neutral-50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">

            {/* Left Column: Official Contact Channels */}
            <div className="lg:col-span-5 space-y-8">
              <div>
                <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
                  {t('contact.badge', 'REACH OUT TO US')}
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight mt-2 mb-4">
                  {t('contact.title', 'Contact Dhanlakshmi')}
                </h2>
                <p className="text-sm sm:text-base text-[#5F6878] leading-relaxed">
                  {t('contact.description', 'Have inquiries regarding merchant onboarding, coupon verification, or draw event schedules? Our central team is available.')}
                </p>
              </div>

              {/* Contact Information Cards */}
              <div className="space-y-4">
                {/* Head Office Address */}
                <div className="bg-white rounded-xl p-4 sm:p-5 border border-neutral-200 shadow-2xs flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1F3A]">
                      {t('contact.headOffice', 'Head Office')}
                    </h4>
                    <p className="text-xs sm:text-sm text-[#5F6878] mt-0.5 leading-relaxed">
                      {t('contact.headOfficeAddress', 'Maharashtra, India')}
                    </p>
                  </div>
                </div>

                {/* Telephone */}
                <div className="bg-white rounded-xl p-4 sm:p-5 border border-neutral-200 shadow-2xs flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1F3A]">
                      {t('contact.phone', 'Telephone Support')}
                    </h4>
                    <a
                      href="tel:+919604025645"
                      className="text-xs sm:text-sm font-semibold text-primary-700 hover:underline block mt-0.5"
                    >
                      +91 9604025645
                    </a>
                    <p className="text-[11px] text-[#5F6878] mt-0.5">
                      {t('contact.phoneHours', 'Monday to Saturday, 10:00 AM - 6:00 PM')}
                    </p>
                  </div>
                </div>

                {/* Email Address */}
                <div className="bg-white rounded-xl p-4 sm:p-5 border border-neutral-200 shadow-2xs flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-gold-50 text-gold-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1F3A]">
                      {t('contact.email', 'Email Communication')}
                    </h4>
                    <a
                      href="mailto:bjdhanlakshmi@gmail.com"
                      className="text-xs sm:text-sm font-semibold text-primary-700 hover:underline block mt-0.5"
                    >
                      {t('contact.emailAddress', 'bjdhanlakshmi@gmail.com')}
                    </a>
                  </div>
                </div>
              </div>

              {/* Direct WhatsApp / Call Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <a
                  href="https://wa.me/9189838898883"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full"
                >
                  <Button
                    variant="outline"
                    fullWidth
                    size="md"
                    className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-semibold"
                    icon={<MessageSquare className="w-4 h-4" />}
                    iconPosition="left"
                  >
                    WhatsApp Support
                  </Button>
                </a>

                <a href="tel:+919604025645" className="w-full">
                  <Button
                    variant="secondary"
                    fullWidth
                    size="md"
                    className="border-neutral-300 text-neutral-800 hover:bg-neutral-100 font-semibold"
                    icon={<Phone className="w-4 h-4" />}
                    iconPosition="left"
                  >
                    Direct Call
                  </Button>
                </a>
              </div>
            </div>

            {/* Right Column: Inquiry Form */}
            <div className="lg:col-span-7">
              <Card variant="prestige" className="p-6 sm:p-10">
                <h3 className="text-xl font-bold text-[#0B1F3A] mb-2">
                  {t('contact.formTitle', 'Send an Inquiry')}
                </h3>
                <p className="text-xs sm:text-sm text-[#5F6878] mb-6">
                  Fill in your details below and an authorized representative will follow up.
                </p>

                {successMessage ? (
                  <div className="p-6 sm:p-8 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-4 animate-in fade-in">
                    <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <div>
                      <p className="text-base font-bold text-emerald-900">
                        Inquiry Received Successfully
                      </p>
                      <p className="text-xs sm:text-sm text-emerald-700 mt-1.5 leading-relaxed">
                        {successMessage}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSuccessMessage(null)}
                      className="border-emerald-600 text-emerald-800 hover:bg-emerald-100 text-xs"
                    >
                      Send Another Inquiry
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {errorMessage && (
                      <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                        <span className="font-medium">{errorMessage}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          {t('contact.fullName', 'Full Name')} *
                        </label>
                        <input
                          required
                          type="text"
                          value={formData.name}
                          onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                          disabled={isSubmitting}
                          maxLength={150}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-xs sm:text-sm text-neutral-800 focus:border-primary-600 focus:ring-1 focus:ring-primary-600 outline-none transition-colors bg-white disabled:bg-neutral-100"
                          placeholder={t('contact.fullNamePlaceholder', 'Enter your name')}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          {t('contact.mobileNumber', 'Mobile Number')} *
                        </label>
                        <input
                          required
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          value={formData.mobile}
                          onChange={(e) => setFormData(prev => ({ ...prev, mobile: sanitizeMobileInput(e.target.value) }))}
                          disabled={isSubmitting}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-xs sm:text-sm text-neutral-800 focus:border-primary-600 focus:ring-1 focus:ring-primary-600 outline-none transition-colors bg-white disabled:bg-neutral-100"
                          placeholder={t('contact.mobilePlaceholder', '10-digit mobile')}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        {t('contact.emailOptional', 'Email Address (Optional)')}
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                        disabled={isSubmitting}
                        maxLength={150}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-xs sm:text-sm text-neutral-800 focus:border-primary-600 focus:ring-1 focus:ring-primary-600 outline-none transition-colors bg-white disabled:bg-neutral-100"
                        placeholder={t('contact.emailPlaceholder', 'name@example.com')}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        {t('contact.subject', 'Inquiry Subject')}
                      </label>
                      <SearchableSelect
                        className="bg-white text-xs sm:text-sm"
                        value={formData.subject}
                        onChange={(val) => setFormData(prev => ({ ...prev, subject: val }))}
                        placeholder={t('contact.subjectGeneral', 'General Inquiry')}
                        options={[
                          { value: t('contact.subjectGeneral', 'General Inquiry'), label: t('contact.subjectGeneral', 'General Inquiry') },
                          { value: t('contact.subjectRegistration', 'Retailer Registration'), label: t('contact.subjectRegistration', 'Retailer Registration') },
                          { value: t('contact.subjectCoupon', 'Coupon Verification'), label: t('contact.subjectCoupon', 'Coupon Verification') },
                          { value: t('contact.subjectDraw', 'Draw & Prize Inquiries'), label: t('contact.subjectDraw', 'Draw & Prize Inquiries') },
                          { value: t('contact.subjectPartnership', 'Channel Partnership'), label: t('contact.subjectPartnership', 'Channel Partnership') },
                        ]}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        {t('contact.message', 'Message')} *
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={formData.message}
                        onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                        disabled={isSubmitting}
                        maxLength={3000}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-xs sm:text-sm text-neutral-800 focus:border-primary-600 focus:ring-1 focus:ring-primary-600 outline-none transition-colors bg-white resize-none disabled:bg-neutral-100"
                        placeholder={t('contact.messagePlaceholder', 'Write your message or inquiry here...')}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      size="md"
                      disabled={isSubmitting}
                      icon={isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    >
                      {isSubmitting ? 'Sending Inquiry...' : t('contact.sendMessage', 'Submit Inquiry')}
                    </Button>
                  </form>
                )}
              </Card>
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}