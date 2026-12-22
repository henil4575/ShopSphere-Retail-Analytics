import { money } from '../lib/format.js'

/** A till receipt. Used for the checkout summary and every order. */
export function Receipt({ items, subtotal, deliveryFee, total, refunded = 0, heading, children, className = '' }) {
  return (
    <div className={`torn bg-white px-6 pb-9 pt-7 ${className}`}>
      {heading && <h2 className="mb-5 text-3xl">{heading}</h2>}
      <ul className="nums space-y-2.5">
        {items.map((i) => (
          <li key={i.id} className="grid grid-cols-[1.8rem_1fr_auto] gap-2 leading-snug">
            <span>{i.qty}</span>
            <span>{i.name}{i.refundedQty > 0 && <span className="block text-sm text-tomato">{i.refundedQty === i.qty ? 'Refunded' : `${i.refundedQty} refunded`}</span>}</span>
            <span>{money(i.price * i.qty)}</span>
          </li>
        ))}
      </ul>
      <dl className="nums mt-5 space-y-1 border-t-2 border-dashed border-beet/30 pt-4">
        <div className="flex justify-between"><dt>Groceries</dt><dd>{money(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Delivery</dt><dd>{deliveryFee ? money(deliveryFee) : 'Free'}</dd></div>
        <div className="display flex justify-between pt-2 text-3xl"><dt>Total</dt><dd>{money(total)}</dd></div>
        {refunded > 0 && <div className="flex justify-between font-semibold text-tomato"><dt>Refunded</dt><dd>−{money(refunded)}</dd></div>}
      </dl>
      {children}
    </div>
  )
}
