import { redirect } from 'next/navigation'

// Historical data is displayed by LegacyItemsSnapshot in the current detail
// screen. Do not keep a second, incompatible production writer reachable.
export default function LegacyJobOrderPage() {
  redirect('/joborder')
}
