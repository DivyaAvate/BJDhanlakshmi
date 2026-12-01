import React from 'react';
import { formatISTDate } from '../../utils/timezone';
import { ORGANIZER_SIGNATURE_BASE64, ORGANIZER_SIGNATURE_SRC } from '../../utils/organizerSignatureBase64';

interface ApprovedRetailerAgreementProps {
  formData: {
    shop_name?: string;
    owner_name?: string;
    address?: string;
    contact_no?: string;
    gst_number?: string;
  };
  selectedPackage?: {
    id: number;
    name: string;
    registration_base_fee: number | string;
    gst_applicable?: boolean;
    gst_rate?: number | string;
  } | null;
  paymentMethod?: string | null;
  currentLanguage?: string;
}

export const ApprovedRetailerAgreement: React.FC<ApprovedRetailerAgreementProps> = ({
  formData,
  selectedPackage,
  paymentMethod,
  currentLanguage = 'mr',
}) => {
  const currentDateStr = formatISTDate(new Date());

  const baseFee = selectedPackage ? Number(selectedPackage.registration_base_fee) : 0;
  const gstRate = selectedPackage?.gst_applicable ? Number(selectedPackage.gst_rate || 18) : 18;
  const gstAmount = baseFee > 0 ? Math.round((baseFee * gstRate) / 100) : 0;
  const totalAmount = baseFee + gstAmount;

  // Marathi is the authoritative governing legal agreement of Maharashtra
  if (currentLanguage === 'mr') {
    return (
      <div className="space-y-5 sm:space-y-6 text-[#172033] leading-relaxed select-text font-sans max-w-full break-words">
        {/* Title Header */}
        <div className="text-center border-b border-[#DDE2E8] pb-4 space-y-1.5">
          <p className="font-semibold text-sm text-[#0B1F3A]">॥ श्री गणेशाय नमः ॥</p>
          <h3 className="font-extrabold text-base sm:text-lg text-[#0B1F3A] tracking-tight">
            व्यावसायिक जाहिरात व मार्केटिंग करारनामा
          </h3>
          <p className="font-bold text-sm text-[#1557B0]">
            धनलक्ष्मी महा इव्हेंट्स — मेगा लकी ड्रॉ महायोजना २०२६
          </p>
          <p className="text-xs text-[#5F6878] italic">
            आज दिनांक {currentDateStr} रोजी, ठिकाण अकलूज / सोलापूर येथे खालील दोन पक्षांमध्ये हा करार स्वेच्छेने व परस्पर संमतीने करण्यात येत आहे.
          </p>
        </div>

        {/* Parties Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 bg-white p-3 sm:p-4 rounded-lg border border-[#E2E8F0] text-xs max-w-full break-words">
          <div className="space-y-1.5 border-b md:border-b-0 md:border-r border-[#E2E8F0] pb-3 md:pb-0 md:pr-4 break-words">
            <p className="font-bold text-sm text-[#0B1F3A] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1557B0] shrink-0" />
              <span>प्रथम पक्ष — आयोजक</span>
            </p>
            <div className="py-1">
              <img
                src={ORGANIZER_SIGNATURE_SRC}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
                }}
                alt="श्री. उत्तम सुखदेव भगत स्वाक्षरी"
                className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
              />
            </div>
            <p className="font-semibold text-[#172033]">श्री. उत्तम सुखदेव भगत</p>
            <p className="text-[#5F6878]">प्रोप्रायटर — धनलक्ष्मी महा इव्हेंट्स</p>
            <p className="text-[#5F6878]">रा. अकलूज, ता. माळशिरस, जि. सोलापूर, महाराष्ट्र.</p>
            <p className="text-[#5F6878]">मोबाईल: 9604025645 / 8983889883</p>
            <p className="text-[11px] text-[#8C95A6] italic mt-1">
              (यापुढे या करारनाम्यात त्यांचा उल्लेख प्रथम पक्ष / आयोजक असा करण्यात येईल.)
            </p>
          </div>

          <div className="space-y-1.5 break-words">
            <p className="font-bold text-sm text-[#0B1F3A] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#C79A3B] shrink-0" />
              <span>द्वितीय पक्ष — सहभागी दुकानदार</span>
            </p>
            <p>
              <strong className="text-[#5F6878]">दुकानाचे नाव:</strong>{' '}
              <span className="font-semibold text-[#0B1F3A] break-all">{formData.shop_name || '__________________________'}</span>
            </p>
            <p>
              <strong className="text-[#5F6878]">मालकाचे नाव:</strong>{' '}
              <span className="font-semibold text-[#0B1F3A] break-all">{formData.owner_name || '__________________________'}</span>
            </p>
            <p>
              <strong className="text-[#5F6878]">व्यवसायाचा पत्ता:</strong>{' '}
              <span className="break-words">{formData.address || '_______________________'}</span>
            </p>
            <p>
              <strong className="text-[#5F6878]">मोबाईल क्रमांक:</strong>{' '}
              <span className="font-mono font-medium break-all">{formData.contact_no || '________________________'}</span>
            </p>
            <p>
              <strong className="text-[#5F6878]">GSTIN (असल्यास):</strong>{' '}
              <span className="font-mono break-all">{formData.gst_number || 'लागू नाही / उपलब्ध नाही'}</span>
            </p>
            <p className="text-[11px] text-[#8C95A6] italic mt-1">
              (यापुढे या करारनाम्यात त्यांचा उल्लेख द्वितीय पक्ष / सहभागी दुकानदार असा करण्यात येईल.)
            </p>
          </div>
        </div>

        <p className="text-xs text-[#5F6878] italic">
          प्रथम पक्ष व द्वितीय पक्ष यांनी खालील अटी व शर्ती मान्य करून हा करार केला आहे.
        </p>

        {/* Clause 1 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१. कराराचा उद्देश :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>प्रथम पक्ष धनलक्ष्मी महा इव्हेंट्स या संस्थेमार्फत जाहिरात, प्रसिद्धी व मार्केटिंगच्या उद्देशाने मेगा लकी ड्रॉ महायोजना २०२६ आयोजित करण्याचा प्रस्ताव करीत आहे.</li>
            <li>द्वितीय पक्ष आपल्या दुकानाच्या जाहिरात व विक्रीवृद्धीसाठी प्रथम पक्षाच्या मार्केटिंग योजनेमध्ये सहभागी होत आहे.</li>
            <li>सदर करार हा जाहिरात व मार्केटिंग सेवा पुरविण्यासाठी असून, दुकानदारास कोणतेही निश्चित ग्राहक, विक्री किंवा आर्थिक नफा मिळण्याची हमी देण्यात येत नाही.</li>
            <li>ग्राहकांना कूपन देण्याची व सोडतीची प्रक्रिया स्वतंत्रपणे निश्चित केलेल्या आणि कायदेशीररीत्या मंजूर नियम व अटींनुसारच राबविण्यात येईल.</li>
          </ol>
        </div>

        {/* Clause 2 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">२. योजनेचे कार्यक्षेत्र :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            सदर योजना केवळ महाराष्ट्र राज्यातील सहभागी दुकानदार व पात्र ग्राहकांपुरती मर्यादित राहील. महाराष्ट्राबाहेरील दुकानदारांचा किंवा ग्राहकांचा या योजनेत समावेश करण्यात येणार नाही.
          </p>
        </div>

        {/* Clause 3 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">३. कराराचा कालावधी :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>सदर करार हा केवळ मेगा लकी ड्रॉ महायोजना २०२६ च्या कालावधीपुरता लागू राहील.</li>
            <li>पोस्टर व योजनेच्या प्रस्तावानुसार कालावधी ०२ जुलै २०२६ ते २० नोव्हेंबर २०२६ असा प्रस्तावित आहे.</li>
            <li>सोडतीची प्रस्तावित तारीख २९ नोव्हेंबर २०२६ आहे.</li>
            <li>सक्षम प्राधिकरणाची परवानगी, कायदेशीर आवश्यकता किंवा इतर अपरिहार्य कारणांमुळे कालावधी किंवा सोडतीच्या तारखेत बदल झाल्यास प्रथम पक्ष द्वितीय पक्षास लेखी किंवा इलेक्ट्रॉनिक माध्यमातून कळवेल.</li>
            <li>हा करार आपोआप पुढील वर्षासाठी किंवा अन्य कोणत्याही योजनेसाठी लागू राहणार नाही.</li>
          </ol>
        </div>

        {/* Clause 4 */}
        <div className="space-y-3">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">४. मार्केटिंग पॅकेज व शुल्क :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            द्वितीय पक्षाने खालील सहा पॅकेजपैकी एक पॅकेज निवडले आहे.
          </p>

          <div className="w-full max-w-full rounded-lg border border-[#DDE2E8] overflow-hidden">
            <table className="w-full max-w-full table-fixed text-[11px] sm:text-xs text-left">
              <thead className="bg-[#F1F5F9] text-[#0B1F3A] font-bold border-b border-[#DDE2E8]">
                <tr>
                  <th className="py-2 px-1.5 sm:px-3 text-left">पॅकेज</th>
                  <th className="py-2 px-1 sm:px-2 text-right sm:text-left">मूळ शुल्क</th>
                  <th className="py-2 px-1 sm:px-2 text-right sm:text-left">GST १८%</th>
                  <th className="py-2 px-1.5 sm:px-3 text-right sm:text-left">एकूण</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                <tr className={selectedPackage?.id === 1 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज १</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ४,३७५</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ७८७.५०</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ ५,१६२.५०</td>
                </tr>
                <tr className={selectedPackage?.id === 2 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज २</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ७,५००</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ १,३५०</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ ८,८५०</td>
                </tr>
                <tr className={selectedPackage?.id === 3 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज ३</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ १२,५००</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ २,२५०</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ १४,७५०</td>
                </tr>
                <tr className={selectedPackage?.id === 4 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज ४</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ २०,०००</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ३,६००</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ २३,६००</td>
                </tr>
                <tr className={selectedPackage?.id === 5 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज ५</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ३१,५००</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ५,६७०</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ ३७,१७०</td>
                </tr>
                <tr className={selectedPackage?.id === 6 ? 'bg-amber-50/70 font-semibold' : ''}>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3">पॅकेज ६</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ४३,०००</td>
                  <td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ ७,७४०</td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ ५०,७४०</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="bg-white p-3 rounded-lg border border-[#DDE2E8] text-xs space-y-1">
            <p className="font-bold text-[#0B1F3A]">द्वितीय पक्षाने निवडलेले पॅकेज :-</p>
            <p><strong className="text-[#5F6878]">पॅकेज क्रमांक / नाव:</strong> <span className="font-semibold text-[#1557B0]">{selectedPackage?.name || 'पॅकेज निवडले नाही'}</span></p>
            <p><strong className="text-[#5F6878]">मूळ शुल्क:</strong> ₹ {baseFee.toLocaleString('en-IN')}</p>
            <p><strong className="text-[#5F6878]">GST १८%:</strong> ₹ {gstAmount.toLocaleString('en-IN')}</p>
            <p><strong className="text-[#5F6878]">एकूण देय रक्कम:</strong> <span className="font-bold text-[#0B1F3A]">₹ {totalAmount.toLocaleString('en-IN')}</span></p>
          </div>
          <p className="text-xs text-[#5F6878] italic">
            वरील रक्कम प्रथम पक्षाच्या जाहिरात व मार्केटिंग सेवेसाठी असेल. लागू GST नियमांनुसार प्रथम पक्षाने योग्य करचलन (Tax Invoice) द्यावे.
          </p>
        </div>

        {/* Clause 5 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">५. पेमेंट करण्याची पद्धत :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>द्वितीय पक्षाने निवडलेल्या पॅकेजचे शुल्क करार करताना किंवा दोन्ही पक्षांनी मान्य केलेल्या वेळापत्रकानुसार अदा करावे.</li>
            <li>पेमेंट रोख, UPI, NEFT, RTGS किंवा बँक ट्रान्सफरद्वारे करता येईल.</li>
            <li>प्रत्येक पेमेंटची अधिकृत पावती किंवा करचलन प्रथम पक्षाकडून देण्यात येईल.</li>
            <li>GST ची आकारणी व जमा करणे लागू कायद्यानुसार करण्यात येईल.</li>
            <li>द्वितीय पक्षाने भरलेले शुल्क हे जाहिरात व मार्केटिंग सेवेसाठी असेल. ते लकी ड्रॉमध्ये प्रवेश मिळवण्यासाठी ग्राहकांकडून घेतलेले शुल्क समजले जाणार नाही.</li>
          </ol>
        </div>

        {/* Clause 6 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">६. प्रथम पक्षाची जबाबदारी :-</h4>
          <p className="text-xs text-[#5F6878] italic">प्रथम पक्षाची जबाबदारी पुढीलप्रमाणे राहील:</p>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>द्वितीय पक्षाच्या दुकानाची योजनेच्या स्वरूपानुसार जाहिरात व प्रसिद्धी करणे.</li>
            <li>निवडलेल्या पॅकेजमध्ये मान्य केलेल्या जाहिरात सुविधा उपलब्ध करून देणे.</li>
            <li>अधिकृत पोस्टर, बॅनर व मार्केटिंग साहित्य उपलब्ध करून देणे.</li>
            <li>योजनेशी संबंधित कूपन व नोंदणीची व्यवस्था करणे.</li>
            <li>पात्र ग्राहकांची माहिती व नोंदी नियमानुसार व्यवस्थापित करणे.</li>
            <li>योजनेची सोडत कायदेशीर परवानगी मिळाल्यानंतरच घेणे.</li>
            <li>विजेत्यांची निवड पारदर्शक पद्धतीने करणे.</li>
            <li>अधिकृतरीत्या जाहीर केलेल्या बक्षिसांचे वितरण लागू कायदेशीर अटींनुसार करणे.</li>
            <li>योजनेसंबंधी ग्राहकांच्या तक्रारींचे निवारण करणे.</li>
            <li>लागू कायद्यानुसार आवश्यक परवाने, मंजुरी व नोंदणी प्राप्त करणे.</li>
          </ol>
        </div>

        {/* Clause 7 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">७. द्वितीय पक्षाची (दुकानदाराची) जबाबदारी :-</h4>
          <p className="text-xs text-[#5F6878] italic">द्वितीय पक्षाची जबाबदारी पुढीलप्रमाणे राहील:</p>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>प्रथम पक्षाने दिलेले अधिकृत पोस्टर व बॅनर दुकानात लावणे.</li>
            <li>ग्राहकांना योजनेची माहिती व नियम समजावून सांगणे.</li>
            <li>पात्र ग्राहकांना मंजूर नियमांनुसार मोफत कूपन देणे.</li>
            <li>कूपनसाठी ग्राहकांकडून स्वतंत्र शुल्क न घेणे.</li>
            <li>खरेदी बिल व कूपनची योग्य नोंद ठेवणे.</li>
            <li>बनावट किंवा डुप्लिकेट कूपन तयार न करणे.</li>
            <li>योजनेच्या नावाने कोणतीही खोटी हमी किंवा दिशाभूल करणारी जाहिरात न करणे.</li>
            <li>ग्राहकांची वैयक्तिक माहिती गोपनीय ठेवणे.</li>
            <li>प्रथम पक्षाच्या पूर्वपरवानगीशिवाय योजनेच्या नियमांत बदल न करणे.</li>
            <li>दुकानातील वस्तूंची गुणवत्ता, किंमत, बिलिंग व विक्री याबाबत लागू ग्राहक संरक्षण कायद्यांचे पालन करणे.</li>
          </ol>
        </div>

        {/* Clause 8 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">८. बक्षिसांची माहिती :-</h4>
          <p className="text-xs font-semibold text-[#0B1F3A] pl-1">
            सदर योजनेमध्ये एकूण ७,७७७ बक्षिसे प्रस्तावित आहेत.
          </p>
          <p className="text-xs text-[#5F6878] italic">त्यामध्ये पुढील प्रमुख बक्षिसांचा समावेश आहे:</p>
          <ul className="list-disc list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li><strong>१. महिंद्रा थार</strong> — ०१</li>
            <li><strong>२. अल्टो</strong> — ०६</li>
            <li><strong>३. ॲक्टिव्हा</strong> — १६</li>
            <li><strong>४. इलेक्ट्रिक स्कूटी</strong> — १३४</li>
            <li><strong>५. सायकल</strong> — ४०२</li>
            <li><strong>६. सोने व चांदीच्या वस्तू.</strong></li>
            <li><strong>७. टीव्ही, फ्रिज, वॉशिंग मशीन, मोबाईल व इतर इलेक्ट्रॉनिक वस्तू.</strong></li>
            <li><strong>८. घरगुती व इतर उपयोगी वस्तू.</strong></li>
          </ul>
          <p className="text-xs text-[#5F6878] italic">
            संपूर्ण बक्षिसांची यादी व संख्या स्वतंत्र परिशिष्टामध्ये जोडण्यात येईल. प्रत्यक्ष बक्षिसांची उपलब्धता, वितरण व विजेत्यांचे हक्क हे अधिकृत जाहिरात, अंतिम नियम व कायदेशीर मंजुरीच्या अधीन राहतील.
          </p>
        </div>

        {/* Clause 9 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">९. ग्राहकांना मोफत कूपन देण्याबाबत :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>पात्र ग्राहकांना त्यांच्या खरेदीच्या बिलानुसार मोफत कूपन देण्यात येतील.</li>
            <li>ग्राहकांकडून कूपनसाठी कोणतीही स्वतंत्र रक्कम स्वीकारली जाणार नाही.</li>
            <li>कूपनची पात्रता, बिलाची किमान रक्कम व प्रत्येक बिलामागील प्रवेशसंख्या याबाबत प्रथम पक्षाने लेखी नियम जाहीर करावेत.</li>
            <li>ग्राहकांची नोंदणी केवळ अधिकृत माध्यमातून करण्यात येईल.</li>
            <li>दुकानदाराने ग्राहकांना बक्षीस निश्चित मिळेल, अशी हमी देऊ नये.</li>
          </ol>
        </div>

        {/* Clause 10 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१०. सोडत व बक्षीस वितरण :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>सोडत केवळ आवश्यक कायदेशीर परवानग्या प्राप्त झाल्यानंतर घेण्यात येईल.</li>
            <li>सोडतीची पद्धत, तारीख, ठिकाण व नियम ग्राहकांना पूर्वसूचनेद्वारे कळविण्यात येतील.</li>
            <li>सोडत पारदर्शक, निष्पक्ष व पडताळणीयोग्य पद्धतीने घेण्यात येईल.</li>
            <li>विजेत्यांची यादी अधिकृत माध्यमातून जाहीर करण्यात येईल.</li>
            <li>बक्षीस स्वीकारण्यासाठी विजेत्याने आवश्यक ओळखपत्रे व कागदपत्रे सादर करावीत.</li>
            <li>बक्षिसांवरील लागू कर व वाहन हस्तांतरणासंबंधीच्या अटी पूर्वघोषित नियमांनुसार पूर्ण केल्या जातील.</li>
          </ol>
        </div>

        {/* Clause 11 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">११. दुकानदारास बक्षीस मिळण्याची हमी नाही :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            या करारामुळे द्वितीय पक्षास किंवा त्याच्या दुकानास कोणतेही निश्चित बक्षीस, नफा, विक्रीवाढ किंवा ग्राहकसंख्या वाढण्याची हमी मिळणार नाही.
            दुकानदार हा केवळ जाहिरात व मार्केटिंग सेवेसाठी निवडलेल्या पॅकेजमध्ये सहभागी होत आहे.
          </p>
        </div>

        {/* Clause 12 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१२. शुल्क परतावा व योजना स्थगित झाल्यास कार्यवाही :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>योजनेची कायदेशीर परवानगी न मिळाल्यास प्रथम पक्षाने योजना सुरू करू नये.</li>
            <li>सक्षम प्राधिकरणाने योजना थांबविण्याचे निर्देश दिल्यास प्रथम पक्षाने त्यांचे पालन करावे.</li>
            <li>योजना कायमस्वरूपी रद्द झाल्यास, प्रत्यक्ष पुरविलेल्या सेवांचा व झालेल्या खर्चाचा तपशील देऊन उर्वरित न वापरलेल्या शुल्काचा परतावा किंवा दोन्ही पक्षांच्या लेखी संमतीने अन्य समायोजन करण्यात येईल.</li>
            <li>परताव्याची प्रक्रिया लागू कायद्यांनुसार व लेखी हिशेबानुसार करण्यात येईल.</li>
          </ol>
        </div>

        {/* Clause 13 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१३. गोपनीयता व ग्राहक माहिती :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            दोन्ही पक्षांनी ग्राहकांचे मोबाईल क्रमांक, खरेदी बिल व इतर वैयक्तिक माहिती केवळ योजनेच्या वैध उद्देशासाठी आणि लागू डेटा संरक्षण कायद्यांनुसार वापरावी. कोणत्याही ग्राहकाची माहिती अनधिकृत व्यक्तीस देऊ नये.
          </p>
        </div>

        {/* Clause 14 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१४. करार समाप्ती :-</h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[#334155] pl-1">
            <li>हा करार सदर योजनेच्या कालावधीपुरता लागू राहील.</li>
            <li>कोणत्याही पक्षाने करारातील महत्त्वाच्या अटींचा भंग केल्यास दुसऱ्या पक्षास लेखी नोटीस देऊन करार समाप्त करण्याचा अधिकार राहील.</li>
            <li>योजनेची कायदेशीर परवानगी नाकारल्यास किंवा योजना रद्द झाल्यास कराराची पुढील अंमलबजावणी थांबविण्यात येईल.</li>
            <li>करार समाप्त झाल्यानंतरही आधी निर्माण झालेल्या वैध आर्थिक व कायदेशीर जबाबदाऱ्या पूर्ण करणे आवश्यक राहील.</li>
          </ol>
        </div>

        {/* Clause 15 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१५. वाद निवारण व न्यायक्षेत्र :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            या करारासंबंधी कोणताही वाद निर्माण झाल्यास प्रथम दोन्ही पक्षांनी परस्पर चर्चेद्वारे तो सोडविण्याचा प्रयत्न करावा. वाद न सुटल्यास लागू कायद्यानुसार सक्षम न्यायालयात दाद मागता येईल.
          </p>
        </div>

        {/* Clause 16 */}
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-[#0B1F3A] border-b border-[#EEF2F6] pb-1">१६. कराराची अंतिम स्वीकृती :-</h4>
          <p className="text-xs text-[#334155] pl-1">
            वरील सर्व अटी व शर्ती दोन्ही पक्षांनी वाचून, समजून व स्वेच्छेने मान्य केल्या आहेत. कोणत्याही पक्षावर दबाव, फसवणूक किंवा जबरदस्ती करण्यात आलेली नाही.
            सदर करारनामा दोन समान प्रतींमध्ये तयार करण्यात आला असून प्रत्येक पक्षास एक प्रत देण्यात येईल.
          </p>
        </div>

        {/* Signatures & Appendix Block */}
        <div className="border-t-2 border-[#DDE2E8] pt-4 space-y-4 text-xs max-w-full break-words">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1.5 break-words">
              <p className="font-bold text-[#0B1F3A]">प्रथम पक्ष — आयोजक</p>
              <div className="py-1">
                <img
                  src={ORGANIZER_SIGNATURE_SRC}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
                  }}
                  alt="श्री. उत्तम सुखदेव भगत स्वाक्षरी"
                  className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
                />
              </div>
              <p>नाव: श्री. उत्तम सुखदेव भगत</p>
              <p>प्रोप्रायटर — धनलक्ष्मी महा इव्हेंट्स</p>
              <p>दिनांक: {currentDateStr}</p>
              <p className="text-[10px] text-[#8C95A6] italic">आयोजक मुद्रा व स्वाक्षरी अभिलेखावर उपलब्ध</p>
            </div>
            <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1 break-words">
              <p className="font-bold text-[#0B1F3A]">द्वितीय पक्ष — सहभागी दुकानदार</p>
              <p>निवडलेले पॅकेज: <span className="break-all">{selectedPackage?.name || '__________________________'}</span></p>
              <p>स्वाक्षरी: [Digital Acknowledgment on Submit]</p>
              <p>नाव: <span className="break-all">{formData.owner_name || '__________________________'}</span></p>
              <p>दुकानाचे नाव: <span className="break-all">{formData.shop_name || '__________________________'}</span></p>
              <p>दिनांक: {currentDateStr}</p>
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded space-y-2 break-words">
            <p className="font-bold text-xs text-[#0B1F3A]">परिशिष्ट — अ : मार्केटिंग पॅकेज निवडपत्र</p>
            <p><strong>दुकानदाराचे नाव:</strong> <span className="break-all">{formData.owner_name || '__________________________'}</span></p>
            <p><strong>दुकानाचे नाव:</strong> <span className="break-all">{formData.shop_name || '__________________________'}</span></p>
            <p><strong>निवडलेले पॅकेज क्रमांक / नाव:</strong> <span className="break-all">{selectedPackage?.name || '__________'}</span></p>
            <p><strong>भरलेली / देय रक्कम:</strong> ₹ {totalAmount.toLocaleString('en-IN')}</p>
            <p><strong>पेमेंट पद्धत:</strong> <span className="break-all">{paymentMethod || '____________________'}</span></p>
            <p><strong>दिनांक:</strong> {currentDateStr}</p>
          </div>
        </div>
      </div>
    );
  }

  // English Translation for English Language View
  if (currentLanguage === 'en') {
    return (
      <div className="space-y-5 sm:space-y-6 text-[#172033] leading-relaxed select-text font-sans max-w-full break-words">
        <div className="text-center border-b border-[#DDE2E8] pb-4 space-y-1.5">
          <p className="font-semibold text-sm text-[#0B1F3A]">॥ Shri Ganeshay Namah ॥</p>
          <h3 className="font-extrabold text-base sm:text-lg text-[#0B1F3A] tracking-tight">
            Commercial Advertisement & Marketing Agreement
          </h3>
          <p className="font-bold text-sm text-[#1557B0]">
            Dhanlakshmi Mahaevents — Mega Lucky Draw Mahayojana 2026
          </p>
          <p className="text-xs text-[#5F6878] italic">
            Executed on {currentDateStr} at Akluj / Solapur between the two parties voluntarily and by mutual consent.
          </p>
          <p className="text-[11px] text-[#8C95A6] font-medium bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
            Note: The official Marathi agreement below represents the legally binding document in the State of Maharashtra.
          </p>
        </div>

        {/* Parties */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 bg-white p-3 sm:p-4 rounded-lg border border-[#E2E8F0] text-xs max-w-full break-words">
          <div className="space-y-1.5 border-b md:border-b-0 md:border-r border-[#E2E8F0] pb-3 md:pb-0 md:pr-4 break-words">
            <p className="font-bold text-sm text-[#0B1F3A]">First Party — Organizer</p>
            <div className="py-1">
              <img
                src={ORGANIZER_SIGNATURE_SRC}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
                }}
                alt="Mr. Uttam Sukhdev Bhagat Signature"
                className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
              />
            </div>
            <p className="font-semibold text-[#172033]">Mr. Uttam Sukhdev Bhagat</p>
            <p className="text-[#5F6878]">Proprietor — Dhanlakshmi Mahaevents</p>
            <p className="text-[#5F6878]">At/Post Akluj, Taluka Malshiras, Dist. Solapur, Maharashtra.</p>
            <p className="text-[#5F6878]">Mobile: 9604025645 / 8983889883</p>
            <p className="text-[11px] text-[#8C95A6] italic">(Hereinafter referred to as the First Party / Organizer.)</p>
          </div>
          <div className="space-y-1.5 break-words">
            <p className="font-bold text-sm text-[#0B1F3A]">Second Party — Participating Merchant</p>
            <p><strong>Shop Name:</strong> <span className="font-semibold break-all">{formData.shop_name || '__________________________'}</span></p>
            <p><strong>Proprietor Name:</strong> <span className="font-semibold break-all">{formData.owner_name || '__________________________'}</span></p>
            <p><strong>Business Address:</strong> <span className="break-words">{formData.address || '_______________________'}</span></p>
            <p><strong>Contact Mobile:</strong> <span className="font-mono break-all">{formData.contact_no || '________________________'}</span></p>
            <p><strong>GSTIN (if applicable):</strong> <span className="font-mono break-all">{formData.gst_number || 'N/A'}</span></p>
            <p className="text-[11px] text-[#8C95A6] italic">(Hereinafter referred to as the Second Party / Merchant.)</p>
          </div>
        </div>

        {/* Clauses 1 - 16 */}
        <div className="space-y-4 text-xs text-[#334155] max-w-full break-words">
          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">1. Purpose of Agreement:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>The First Party proposes to organize the Mega Lucky Draw Mahayojana 2026 through Dhanlakshmi Mahaevents for advertising, publicity, and marketing purposes.</li>
              <li>The Second Party joins the First Party's marketing scheme for advertising and promotional sales growth of their retail establishment.</li>
              <li>This agreement is strictly for providing advertising and marketing services; no guaranteed customer count, sales volume, or commercial profit is promised to the merchant.</li>
              <li>Coupon distribution and draw execution shall be conducted strictly under independently determined, legally authorized rules and conditions.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">2. Scope & Territorial Jurisdiction:</h4>
            <p className="pl-1">This scheme is limited solely to participating merchants and eligible patrons residing within the State of Maharashtra. Merchants or patrons outside Maharashtra are not included in this scheme.</p>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">3. Duration of Agreement:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>This agreement remains effective solely for the duration of Mega Lucky Draw Mahayojana 2026.</li>
              <li>The proposed event duration per official posters is July 02, 2026, to November 20, 2026.</li>
              <li>The proposed draw date is November 29, 2026.</li>
              <li>In the event of changes due to competent regulatory approval, statutory requirements, or unavoidable circumstances, the First Party shall notify the Second Party via written or electronic channels.</li>
              <li>This contract shall not automatically renew for subsequent years or other promotional campaigns.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">4. Marketing Packages & Event Fees:</h4>
            <p className="pl-1 mb-2">The Second Party has selected one of the following six commercial marketing packages:</p>
            <div className="w-full max-w-full rounded-lg border border-[#DDE2E8] overflow-hidden">
              <table className="w-full max-w-full table-fixed text-[11px] sm:text-xs text-left">
                <thead className="bg-[#F1F5F9] text-[#0B1F3A] font-bold">
                  <tr>
                    <th className="py-2 px-1.5 sm:px-3 text-left">Package</th>
                    <th className="py-2 px-1 sm:px-2 text-right sm:text-left">Base Fee</th>
                    <th className="py-2 px-1 sm:px-2 text-right sm:text-left">GST 18%</th>
                    <th className="py-2 px-1.5 sm:px-3 text-right sm:text-left">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 1</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 4,375</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 787.50</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 5,162.50</td></tr>
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 2</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 7,500</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 1,350</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 8,850</td></tr>
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 3</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 12,500</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 2,250</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 14,750</td></tr>
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 4</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 20,000</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 3,600</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 23,600</td></tr>
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 5</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 31,500</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 5,670</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 37,170</td></tr>
                  <tr><td className="py-1.5 sm:py-2 px-1.5 sm:px-3">Package 6</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 43,000</td><td className="py-1.5 sm:py-2 px-1 sm:px-2 text-right sm:text-left">₹ 7,740</td><td className="py-1.5 sm:py-2 px-1.5 sm:px-3 text-right sm:text-left font-semibold text-[#1557B0]">₹ 50,740</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">5. Payment Terms & Methods:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Fees are payable upon agreement execution or per agreed schedule.</li>
              <li>Payment accepted via Cash, UPI, NEFT, RTGS, or Bank Transfer.</li>
              <li>Official receipt or GST Tax Invoice will be provided by the First Party.</li>
              <li>GST levy and remittance shall comply with statutory taxation law.</li>
              <li>Fees paid represent commercial marketing services and shall not be construed as lottery entry consideration.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">6. Obligations of the First Party (Organizer):</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Conduct campaign advertising and publicity per package specifications.</li>
              <li>Provide promised advertising facilities, banners, and promotional literature.</li>
              <li>Administer coupon allocations and platform customer registrations.</li>
              <li>Execute transparent draw following all legal authorizations.</li>
              <li>Distribute announced prizes under applicable statutory requirements.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">7. Obligations of the Second Party (Merchant):</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Display official promotional posters and banners in retail store.</li>
              <li>Explain scheme rules truthfully to patrons; issue free coupons per rules.</li>
              <li>Collect zero extra fee from patrons for lucky draw coupons.</li>
              <li>Maintain authentic billing records; create no counterfeit or duplicate coupons.</li>
              <li>Comply fully with applicable consumer protection and trade legislation.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">8. Grand Prize Allocation (7,777 Total Prizes):</h4>
            <p className="pl-1 font-medium mb-1">A total of 7,777 prizes are allocated for this grand campaign, including:</p>
            <ul className="list-disc list-inside space-y-1 pl-1">
              <li><strong>1. Mahindra Thar</strong> — 01</li>
              <li><strong>2. Alto Car</strong> — 06</li>
              <li><strong>3. Activa Scooter</strong> — 16</li>
              <li><strong>4. Electric Scooty</strong> — 134</li>
              <li><strong>5. Bicycle</strong> — 402</li>
              <li><strong>6. Gold & Silver items.</strong></li>
              <li><strong>7. TV, Refrigerator, Washing Machine, Mobile & other Electronic appliances.</strong></li>
              <li><strong>8. Household and everyday utility items.</strong></li>
            </ul>
            <p className="text-[11px] text-[#5F6878] italic mt-1 pl-1">
              The full prize list and quantity schedule are attached in the official annexure. Actual prize delivery and winner rights remain subject to statutory compliance, official terms, and valid regulatory approvals.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">9. Free Lucky Draw Coupon Issuance to Patrons:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Eligible patrons shall receive free lucky draw coupons against genuine purchase bills as per scheme criteria.</li>
              <li>No separate or additional fee, surcharge, or monetary consideration shall be collected from patrons for coupon issuance.</li>
              <li>The First Party shall announce clear written rules regarding coupon eligibility, minimum purchase bill amounts, and coupon allocation per bill.</li>
              <li>Patron registration and coupon issuance shall be conducted strictly through authorized digital or official physical channels.</li>
              <li>The Merchant shall not promise, represent, or guarantee any prize to any patron.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">10. Lucky Draw Execution & Prize Distribution:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>The lucky draw shall be conducted strictly after obtaining all necessary statutory and regulatory permissions.</li>
              <li>The draw procedure, scheduled date, venue, and rules shall be communicated to patrons in advance through public notices.</li>
              <li>The draw shall be executed in a completely transparent, impartial, and publicly verifiable manner.</li>
              <li>The official list of winners shall be published through official media channels and portals.</li>
              <li>To claim prizes, winners must present valid identity proof, original purchase bill, and verification documents.</li>
              <li>Applicable statutory taxes (including TDS on winnings) and vehicle registration/transfer charges shall be fulfilled per prevailing laws and pre-announced terms.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">11. No Guarantee of Prize, Profit or Commercial Sales to Merchant:</h4>
            <p className="pl-1">
              This agreement does not guarantee any prize, commercial sales volume, monetary profit, or specific customer footfall to the Second Party or their retail store. The Merchant participates solely for commercial advertisement and marketing services under the selected package.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">12. Fee Refund & Scheme Postponement/Cancellation Terms:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>If statutory permissions or regulatory clearances are not obtained, the First Party shall not proceed with the campaign.</li>
              <li>If competent authorities direct the postponement or suspension of the scheme, the First Party shall strictly comply with such directives.</li>
              <li>In the event of permanent cancellation, after accounting for advertising/marketing services already rendered and verified operational expenses, the unutilized portion of the package fees shall be refunded or adjusted by mutual written agreement.</li>
              <li>All refund or settlement procedures shall be processed in accordance with applicable statutory laws and transparent written account statements.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">13. Confidentiality & Patron Data Privacy:</h4>
            <p className="pl-1">
              Both parties agree to treat patron mobile numbers, billing details, and personal data with strict confidentiality and use them solely for legitimate scheme administration in compliance with prevailing data protection laws. Customer data shall not be shared with, sold to, or disclosed to unauthorized third parties.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">14. Termination of Agreement:</h4>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>This agreement shall naturally terminate upon completion of the Mega Lucky Draw Mahayojana 2026 event cycle.</li>
              <li>Either party may terminate this agreement upon written notice if the other party commits a material breach of essential terms.</li>
              <li>In the event that statutory permission is revoked or the scheme is officially cancelled, further performance under this agreement shall cease immediately.</li>
              <li>Termination shall not extinguish valid financial or legal obligations accrued prior to termination.</li>
            </ol>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">15. Dispute Resolution & Solapur Jurisdiction:</h4>
            <p className="pl-1">
              In the event of any dispute or difference arising out of or in connection with this agreement, the parties shall first attempt to resolve it amicably through mutual discussion. If the dispute remains unresolved, it shall be subject to the exclusive jurisdiction of the competent courts in Solapur, Maharashtra.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-sm text-[#0B1F3A]">16. Final Acceptance & Execution:</h4>
            <p className="pl-1">
              Both parties declare that they have carefully read, fully understood, and voluntarily accepted all the above terms and conditions without any coercion, misrepresentation, or duress. This agreement is executed in two identical counterparts, one for each party.
            </p>
          </div>
        </div>

        {/* Signatures & Appendix Block */}
        <div className="border-t-2 border-[#DDE2E8] pt-4 space-y-4 text-xs max-w-full break-words">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1.5 break-words">
              <p className="font-bold text-[#0B1F3A]">First Party — Organizer</p>
              <div className="py-1">
                <img
                  src={ORGANIZER_SIGNATURE_SRC}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
                  }}
                  alt="Mr. Uttam Sukhdev Bhagat Signature"
                  className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
                />
              </div>
              <p>Name: Mr. Uttam Sukhdev Bhagat</p>
              <p>Proprietor — Dhanlakshmi Mahaevents</p>
              <p>Execution Date: {currentDateStr}</p>
              <p className="text-[10px] text-[#8C95A6] italic">Organizer Seal & Signature on Record</p>
            </div>
            <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1 break-words">
              <p className="font-bold text-[#0B1F3A]">Second Party — Participating Merchant</p>
              <p>Selected Package: <span className="break-all">{selectedPackage?.name || '__________________________'}</span></p>
              <p>Signature: [Digital Acknowledgment on Submit]</p>
              <p>Name: <span className="break-all">{formData.owner_name || '__________________________'}</span></p>
              <p>Shop Name: <span className="break-all">{formData.shop_name || '__________________________'}</span></p>
              <p>Date: {currentDateStr}</p>
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded space-y-2 break-words">
            <p className="font-bold text-xs text-[#0B1F3A]">Appendix — A : Marketing Package Selection Letter</p>
            <p><strong>Merchant Name:</strong> <span className="break-all">{formData.owner_name || '__________________________'}</span></p>
            <p><strong>Shop Name:</strong> <span className="break-all">{formData.shop_name || '__________________________'}</span></p>
            <p><strong>Selected Package:</strong> <span className="break-all">{selectedPackage?.name || '__________'}</span></p>
            <p><strong>Payable / Paid Amount:</strong> ₹ {totalAmount.toLocaleString('en-IN')}</p>
            <p><strong>Payment Method:</strong> <span className="break-all">{paymentMethod || '____________________'}</span></p>
            <p><strong>Date:</strong> {currentDateStr}</p>
          </div>
        </div>
      </div>
    );
  }

  // Hindi View
  return (
    <div className="space-y-5 sm:space-y-6 text-[#172033] leading-relaxed select-text font-sans max-w-full break-words">
      <div className="text-center border-b border-[#DDE2E8] pb-4 space-y-1.5">
        <p className="font-semibold text-sm text-[#0B1F3A]">॥ श्री गणेशाय नमः ॥</p>
        <h3 className="font-extrabold text-base sm:text-lg text-[#0B1F3A] tracking-tight">
          व्यावसायिक विज्ञापन एवं विपणन (मार्केटिंग) अनुबंध
        </h3>
        <p className="font-bold text-sm text-[#1557B0]">
          धनलक्ष्मी महा इवेंट्स — मेगा लकी ड्रॉ महायोजना २०२६
        </p>
        <p className="text-xs text-[#5F6878] italic">
          दिनांक {currentDateStr} को अकलूज/सोलापुर में दोनों पक्षों द्वारा स्वेच्छा एवं परस्पर सहमति से निष्पादित।
        </p>
        <p className="text-[11px] text-[#8C95A6] font-medium bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
          सूचना: महाराष्ट्र राज्य के लिए मराठी में मूल अनुबंध ही आधिकारिक कानूनी दस्तावेज है।
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 bg-white p-3 sm:p-4 rounded-lg border border-[#E2E8F0] text-xs max-w-full break-words">
        <div className="space-y-1.5 border-b md:border-b-0 md:border-r border-[#E2E8F0] pb-3 md:pb-0 md:pr-4 break-words">
          <p className="font-bold text-sm text-[#0B1F3A]">प्रथम पक्ष — आयोजक</p>
          <div className="py-1">
            <img
              src={ORGANIZER_SIGNATURE_SRC}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
              }}
              alt="श्री. उत्तम सुखदेव भगत हस्ताक्षर"
              className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
            />
          </div>
          <p className="font-semibold text-[#172033]">श्री. उत्तम सुखदेव भगत</p>
          <p className="text-[#5F6878]">प्रोप्राइटर — धनलक्ष्मी महा इवेंट्स</p>
          <p className="text-[#5F6878]">मु.पो. अकलूज, ता. मालशिरस, जि. सोलापुर, महाराष्ट्र.</p>
          <p className="text-[#5F6878]">मोबाइल: 9604025645 / 8983889883</p>
        </div>
        <div className="space-y-1.5 break-words">
          <p className="font-bold text-sm text-[#0B1F3A]">द्वितीय पक्ष — सहभागी दुकानदार</p>
          <p><strong>दुकान का नाम:</strong> <span className="font-semibold break-all">{formData.shop_name || '__________________________'}</span></p>
          <p><strong>मालिक का नाम:</strong> <span className="font-semibold break-all">{formData.owner_name || '__________________________'}</span></p>
          <p><strong>व्यवसाय का पता:</strong> <span className="break-words">{formData.address || '_______________________'}</span></p>
          <p><strong>मोबाइल नंबर:</strong> <span className="font-mono break-all">{formData.contact_no || '________________________'}</span></p>
        </div>
      </div>

      <div className="space-y-3 text-xs text-[#334155] max-w-full break-words">
        <p><strong>१. अनुबंध का उद्देश्य:</strong> धनलक्ष्मी महा इवेंट्स द्वारा आयोजित मेगा लकी ड्रॉ महायोजना २०२६ के अंतर्गत द्वितीय पक्ष के स्टोर के प्रचार और बिक्री वृद्धि हेतु सहभागिता।</p>
        <p><strong>२. कार्यक्षेत्र:</strong> यह योजना केवल महाराष्ट्र राज्य के सहभागी दुकानदारों एवं पात्र ग्राहकों तक सीमित रहेगी।</p>
        <p><strong>३. अनुबंध की अवधि:</strong> ०२ जुलाई २०२६ से २० नवंबर २०२६ तक। प्रस्तावित ड्रॉ तिथि: २९ नवंबर २०२६।</p>
        <p><strong>४. पैकेज एवं शुल्क:</strong> पैकेज १ (₹ ५,१६२.५०) से पैकेज ६ (₹ ५०,७४० GST सहित)। चयनित पैकेज: <span className="font-semibold text-[#1557B0]">{selectedPackage?.name || 'लागू पैकेज'}</span> (कुल ₹ {totalAmount.toLocaleString('en-IN')})।</p>
        <p><strong>५ - १६. दायित्व, पुरस्कार एवं गोपनीयता:</strong> कुल ७,७७७ पुरस्कार (महिंद्रा थार, ऑल्टो, एक्टिवा, इलेक्ट्रिक स्कूटी, साइकिल, स्वर्ण-रजत वस्तुएं इत्यादि)। ग्राहकों को निःशुल्क कूपन वितरण। किसी भी विवाद का निपटारा सोलापुर अधिकार क्षेत्र के अंतर्गत होगा।</p>
      </div>

      {/* Signatures & Appendix Block */}
      <div className="border-t-2 border-[#DDE2E8] pt-4 space-y-4 text-xs max-w-full break-words">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1.5 break-words">
            <p className="font-bold text-[#0B1F3A]">प्रथम पक्ष — आयोजक</p>
            <div className="py-1">
              <img
                src={ORGANIZER_SIGNATURE_SRC}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = ORGANIZER_SIGNATURE_BASE64;
                }}
                alt="श्री. उत्तम सुखदेव भगत हस्ताक्षर"
                className="h-11 sm:h-12 w-auto max-w-[160px] object-contain block"
              />
            </div>
            <p>नाम: श्री. उत्तम सुखदेव भगत</p>
            <p>प्रोप्राइटर — धनलक्ष्मी महा इवेंट्स</p>
            <p>दिनांक: {currentDateStr}</p>
            <p className="text-[10px] text-[#8C95A6] italic">आयोजक मुद्रा एवं हस्ताक्षर रिकॉर्ड पर उपलब्ध</p>
          </div>
          <div className="p-3 bg-white border border-[#E2E8F0] rounded space-y-1 break-words">
            <p className="font-bold text-[#0B1F3A]">द्वितीय पक्ष — सहभागी दुकानदार</p>
            <p>चयनित पैकेज: <span className="break-all">{selectedPackage?.name || '__________________________'}</span></p>
            <p>हस्ताक्षर: [Digital Acknowledgment on Submit]</p>
            <p>नाम: <span className="break-all">{formData.owner_name || '__________________________'}</span></p>
            <p>दुकान का नाम: <span className="break-all">{formData.shop_name || '__________________________'}</span></p>
            <p>दिनांक: {currentDateStr}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

