// TechTutor Academy - Main Application JavaScript
// Optimized for performance - loaded with defer attribute

// ======================
// Promo Button Functionality
// ======================
let promoButtonHidden = false;

function togglePromoButton() {
  const promoButton = document.getElementById('floatingPromo');
  const toggleIcon = document.getElementById('toggleIcon');
  const isMobile = window.innerWidth < 768;
  const keepVisible = isMobile ? '36px' : '48px';

  if (promoButtonHidden) {
    promoButton.style.transform = 'translateY(-50%) translateX(0)';
    toggleIcon.style.transform = 'rotate(0deg)';
    promoButtonHidden = false;
  } else {
    const hideAmount = `calc(100% - ${keepVisible})`;
    promoButton.style.transform = `translateY(-50%) translateX(${hideAmount})`;
    toggleIcon.style.transform = 'rotate(180deg)';
    promoButtonHidden = true;
  }
}

function openPromoPopup() {
  const modal = document.getElementById('promoModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
}

function closePromoPopup(event) {
  if (!event || event.target.id === 'promoModal' || event.type === 'click') {
    const modal = document.getElementById('promoModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = 'auto';
  }
}
