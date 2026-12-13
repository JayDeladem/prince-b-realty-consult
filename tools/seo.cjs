const SITE = 'https://jaydeladem.github.io/prince-b-realty-consult/';
const API = 'https://api.princebrealty.com/api/v1';
const pages = {
  'index.html': ['Real Estate & Property Consultancy in Ghana | Prince B Realty Consult', 'Buy, sell and invest in Ghana with Prince B Realty Consult. Property valuation, registration and mortgage brokerage from our office at Ashaiman Roundabout.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171640/prince-b/frontend/hero.avif.avif'],
  'about.html': ['About Our Ghana Property Consultancy | Prince B Realty Consult', 'Meet Prince B Realty Consult, based at Ashaiman Roundabout, Greater Accra. Professional guidance to buy, sell, register and invest in property in Ghana.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171648/prince-b/frontend/office.avif.avif'],
  'services.html': ['Property Valuation, Sales & Registration | Prince B Realty Consult', 'Explore property valuation, buying and selling, property registration, investment appraisal, market research and mortgage brokerage services in Ghana.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171619/prince-b/frontend/consultation.avif.avif'],
  'properties.html': ['Houses, Apartments & Land in Ghana | Prince B Realty Consult', 'Explore published houses, apartments and land in Ghana. View property locations, prices, photographs and features, and contact Prince B Realty Consult for a viewing.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171644/prince-b/frontend/hse2.avif.avif'],
  'contact.html': ['Contact Our Ashaiman Office | Prince B Realty Consult', 'Contact Prince B Realty Consult at First Floor Agbotui Flat, Ashaiman Roundabout, Greater Accra. Call +233 54 017 9637 for property enquiries and consultations.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171648/prince-b/frontend/office.avif.avif'],
  'gallery.html': ['Property Photos & Site Inspections in Ghana | Prince B Realty Consult', 'Browse property photographs, projects and site inspections from Prince B Realty Consult, providing real estate and property consultancy services in Ghana.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171569/prince-b/frontend/a11.jpeg.jpg'],
  'faq.html': ['Ghana Property Services FAQs | Prince B Realty Consult', 'Find answers about buying and selling property, valuation, land documentation, registration and working with Prince B Realty Consult in Ghana.', 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171722/prince-b/frontend/prince-b-logo.png.png'],
};
const canonical = file => new URL(file === 'index.html' ? '' : file, SITE).href;
const propertyPath = slug => `properties/${slug}/`;
function metadata(document, {title, description, url, image, imageAlt, noindex = false}) {
  document.title = title;
  document.head.querySelectorAll('meta[name="description"],meta[name="robots"],link[rel="canonical"],meta[property^="og:"],meta[name^="twitter:"]').forEach(el => el.remove());
  const meta = (key, value, property = false) => {
    const el = document.createElement('meta'); el.setAttribute(property ? 'property' : 'name', key); el.content = value; document.head.append(el);
  };
  meta('description', description);
  if (noindex) meta('robots', 'noindex, follow');
  if (url) { const link = document.createElement('link'); link.rel = 'canonical'; link.href = url; document.head.append(link); }
  if (url && image) {
    for (const [key, value] of Object.entries({type:'website', site_name:'Prince B Realty Consult', locale:'en_GH', title, description, url, image:new URL(image, SITE).href, 'image:alt':imageAlt || title})) meta('og:' + key, value, true);
    meta('twitter:card', 'summary_large_image');
    meta('twitter:title', title); meta('twitter:description', description); meta('twitter:image', new URL(image, SITE).href);
  }
}
module.exports = { SITE, API, pages, canonical, propertyPath, metadata };
