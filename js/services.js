/* Public services catalogue. Content is rendered as text, never as HTML. */
const serviceMounts = [
    { element: document.querySelector('#home-services-list'), cardClass: 'service-card', link: false },
    { element: document.querySelector('#services-list'), cardClass: 'full-service-card', link: true },
].filter(mount => mount.element);

if (serviceMounts.length) {
    function serviceElement(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    async function renderServices() {
        serviceMounts.forEach(mount => mount.element.setAttribute('aria-busy', 'true'));
        try {
            const services = await WCM.get('/services');
            if (!Array.isArray(services) || services.some(service =>
                !service || typeof service.title !== 'string' || typeof service.description !== 'string' || typeof service.icon !== 'string'
            )) throw new Error('Invalid services response');
            serviceMounts.forEach(mount => {
                mount.element.replaceChildren();
                if (!services.length) {
                    const message = serviceElement('p', 'content-unavailable', 'No services have been published yet. Please contact our team.');
                    message.setAttribute('role', 'status');
                    mount.element.append(message);
                    return;
                }
                const visibleServices = mount.link ? services : services.slice(0, 3);
                visibleServices.forEach(service => {
                    const card = serviceElement('article', mount.cardClass);
                    const icon = serviceElement('div', 'service-icon', service.icon);
                    icon.setAttribute('aria-hidden', 'true');
                    card.append(icon, serviceElement('h3', '', service.title), serviceElement('p', '', service.description));
                    if (mount.link) {
                        const link = serviceElement('a', 'service-link', 'Enquire About This Service →');
                        link.href = 'contact.html';
                        card.append(link);
                    }
                    mount.element.append(card);
                });
            });
        } catch (_) {
            serviceMounts.forEach(mount => {
                if (mount.element.dataset.prerendered === 'true') return;
                const message = serviceElement('p', 'content-unavailable', 'Services are temporarily unavailable. Please try again or contact our team.');
                message.setAttribute('role', 'status');
                const retry = serviceElement('button', 'btn btn-outline content-retry', 'Try again');
                retry.type = 'button';
                retry.addEventListener('click', renderServices);
                mount.element.replaceChildren(message, retry);
            });
        } finally {
            serviceMounts.forEach(mount => mount.element.setAttribute('aria-busy', 'false'));
        }
    }
    renderServices();
}
