import { redirect } from 'next/navigation';

/** The usage of the drills moved into Site Stats. */
export default function Page() {
    redirect('/admin/stats?tab=drills');
}
