import { useEffect, useMemo, useState } from "react";
import { EmptyState, ErrorBanner, ListToolbar, LoadingState, PageHeader, Pagination } from "../../components/Layout";
import { formatTrafficDay, TrafficChart } from "../../components/TrafficChart";
import { api, type SiteAnalyticsDay } from "../../lib/api";
import { DEFAULT_PAGE_SIZE, paginateLocal, resultRange } from "../../lib/listPaging";

function ymd(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return { from: ymd(from), to: ymd(to) };
}

export function TrafficPage() {
  const defaults = useMemo(defaultRange, []);
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [days, setDays] = useState<SiteAnalyticsDay[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await api<SiteAnalyticsDay[]>(`/admin/analytics/daily?from=${from}&to=${to}`);
        if (!cancelled) {
          setDays(data);
          setPage(1);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load traffic");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const newestFirst = useMemo(() => [...days].reverse(), [days]);
  const paged = useMemo(
    () =>
      paginateLocal(newestFirst, page, pageSize, appliedQuery, (item, q) =>
        formatTrafficDay(item.date).toLowerCase().includes(q),
      ),
    [newestFirst, page, pageSize, appliedQuery],
  );

  const totals = days.reduce(
    (acc, d) => ({
      uniqueVisitors: acc.uniqueVisitors + d.uniqueVisitors,
      pageViews: acc.pageViews + d.pageViews,
      newAccounts: acc.newAccounts + d.newAccounts,
    }),
    { uniqueVisitors: 0, pageViews: 0, newAccounts: 0 },
  );

  return (
    <>
      <PageHeader title="Traffic" subtitle="Unique visitors, page views, and new accounts by shop day (Asia/Kolkata)." />
      <ErrorBanner message={error} />
      <section className="panel traffic-filters-panel">
        <div className="traffic-filters">
          <label>
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </section>
      {loading ? (
        <LoadingState label="Loading traffic…" />
      ) : (
        <>
          <section className="panel" style={{ marginBottom: 12 }}>
            <div className="panel-heading">
              <div>
                <p className="kicker">Trend</p>
                <h3 className="traffic-totals">
                  <span className="chip unique">{totals.uniqueVisitors} visitors</span>
                  <span className="chip views">{totals.pageViews} views</span>
                  <span className="chip accounts">{totals.newAccounts} new accounts</span>
                </h3>
              </div>
            </div>
            <TrafficChart days={days} />
          </section>
          <ListToolbar
            query={query}
            onQueryChange={setQuery}
            placeholder="Search dates…"
            onApply={() => {
              setPage(1);
              setAppliedQuery(query);
            }}
            onClear={() => {
              setQuery("");
              setAppliedQuery("");
              setPage(1);
            }}
            resultLabel={resultRange(paged.page, paged.pageSize, paged.totalCount)}
          />
          <section className="panel data-table traffic-days">
            <div className="table-head cols-4">
              <span>Date</span>
              <span>Unique visitors</span>
              <span>Page views</span>
              <span>New accounts</span>
            </div>
            {paged.items.map((day) => (
              <div className="table-row cols-4" key={day.date}>
                <strong>{formatTrafficDay(day.date)}</strong>
                <span>{day.uniqueVisitors}</span>
                <span>{day.pageViews}</span>
                <span>{day.newAccounts}</span>
              </div>
            ))}
            {paged.items.length === 0 && <EmptyState message="No days in this range." />}
          </section>
          <Pagination
            page={paged.page}
            pageSize={paged.pageSize}
            totalCount={paged.totalCount}
            onChange={setPage}
            onPageSizeChange={(size) => {
              setPage(1);
              setPageSize(size);
            }}
          />
        </>
      )}
    </>
  );
}
