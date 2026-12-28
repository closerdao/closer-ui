import { useRouter } from 'next/router';

import { useTranslations } from 'next-intl';

import { useLivePaymentConfig } from '../../hooks/useLivePaymentConfig';
import { CloserCurrencies, Price } from '../../types';
import { chargeAccountFromCache } from '../../utils/stripeAccounts';
import { isCardPaymentReady } from '../../utils/stripeConnect.helpers';
import { StripeElements } from '../StripeCard';
import { Information } from '../ui';
import HeadingRow from '../ui/HeadingRow';
import ProductCheckoutForm from './ProductCheckoutForm';

interface ProductCheckoutProps {
  productType: string;
  productId: string;
  total: Price<CloserCurrencies>;
}

const ProductCheckout = ({
  productType,
  productId,
  total,
}: ProductCheckoutProps) => {
  const t = useTranslations();

  const router = useRouter();
  const paymentConfig = useLivePaymentConfig();
  const routed = chargeAccountFromCache(
    paymentConfig,
    productType === 'lesson' ? 'lessons' : 'products',
  );
  const cardPaymentReady = isCardPaymentReady(paymentConfig, routed.accountId);

  const buttonDisabled = false;

  if (!process.env.NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY) {
    throw new Error('NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY is not set');
  }

  if (!cardPaymentReady) {
    return (
      <div>
        <HeadingRow>
          <span className="mr-2">💲</span>
          <span>{t('bookings_checkout_step_payment_title')}</span>
        </HeadingRow>
        <Information>{t('stay_create_card_unavailable')}</Information>
      </div>
    );
  }

  const onSuccess = () => {
    router.push(`/learn/${productId}/confirmation`);
  };

  return (
    <div>
      <HeadingRow>
        <span className="mr-2">💲</span>
        <span>{t('bookings_checkout_step_payment_title')}</span>
      </HeadingRow>

      <StripeElements
        key={routed.accountId || 'default'}
        accountId={routed.accountId}
      >
        <ProductCheckoutForm
          productType={productType}
          productId={productId}
          onSuccess={onSuccess}
          cardElementClassName="w-full h-14 rounded-2xl bg-background border border-neutral-200 px-4 py-4"
          buttonDisabled={buttonDisabled}
          total={total}
        />
      </StripeElements>
    </div>
  );
};

export default ProductCheckout;
