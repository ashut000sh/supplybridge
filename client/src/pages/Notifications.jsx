import { LuBell, LuCheckCheck, LuFileText, LuReceipt, LuPackage, LuHandshake, LuStar } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { Link } from '../lib/router.jsx';
import { dateTime, timeAgo } from '../lib/format.js';
import { Button, Card, EmptyState, ErrorState, Loading, PageHeader, cx } from '../components/ui.jsx';

const ICON = { request: LuFileText, quotation: LuReceipt, order: LuPackage, relationship: LuHandshake, evaluation: LuStar };

export default function Notifications() {
  const { data, error, loading, reload } = useApi('/notifications');
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const readAll = async () => { await api.post('/notifications/read-all'); reload(); };
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${data.unread} unread`} actions={data.unread > 0 && <Button variant="secondary" icon={LuCheckCheck} onClick={readAll}>Mark all as read</Button>} />
      <Card>
        {!data.notifications.length ? <EmptyState icon={LuBell} title="No notifications" message="Updates about requests, quotations and orders appear here." /> : (
          <ul className="divide-y divide-slate-100">
            {data.notifications.map((n) => {
              const Icon = ICON[n.notification_type] || LuBell;
              return (
                <li key={n.id}>
                  <Link to={n.link || '#'} onClick={() => !n.is_read && api.post(`/notifications/${n.id}/read`)}
                    className={cx('flex gap-4 px-5 py-4 transition hover:bg-slate-50', !n.is_read && 'bg-brand-50/40')}>
                    <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', n.is_read ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-600')}><Icon className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">{n.title}{!n.is_read && <span className="size-2 rounded-full bg-brand-500" />}</p>
                      <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400" title={dateTime(n.created_at)}>{timeAgo(n.created_at)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
