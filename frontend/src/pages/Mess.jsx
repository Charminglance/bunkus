import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { messAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, FormField, Spinner } from '../components/common/UI';
import { UtensilsCrossed, Save, ToggleLeft, ToggleRight, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, addDays } from 'date-fns';
import toast from 'react-hot-toast';

const MEALS = ['breakfast','lunch','snacks','dinner'];
const MEAL_TIMES = { breakfast:'8:00 AM', lunch:'12:30 PM', snacks:'4:00 PM', dinner:'7:30 PM' };

// Read-only student menu view + opt-out toggles
function StudentMessView() {
  const [menu, setMenu] = useState({});
  const [optOuts, setOptOuts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState({});

  const today = new Date().toISOString().split('T')[0];
  const tomorrow = addDays(new Date(), 1).toISOString().split('T')[0];
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i).toISOString().split('T')[0]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      messAPI.menu({ start_date: today, end_date: days[6] }),
      messAPI.getOptOuts(),
    ]).then(([menuRes, optOutRes]) => {
      const m = {};
      menuRes.data.data.forEach(item => {
        if (!m[item.date]) m[item.date] = {};
        m[item.date][item.meal] = item;
      });
      setMenu(m);
      setOptOuts(optOutRes.data.data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const isOptedOut = (date, meal) => optOuts.some(o => o.date === date && o.meal === meal);
  const isAutoOpted = (date, meal) => optOuts.some(o => o.date === date && o.meal === meal && o.auto_opted);

  const toggleOptOut = async (date, meal) => {
    if (date < tomorrow) return toast.error('Can only opt out for tomorrow or later');
    const key = `${date}-${meal}`;
    setToggling(t => ({ ...t, [key]: true }));
    try {
      const existing = optOuts.find(o => o.date === date && o.meal === meal);
      if (existing) {
        if (existing.auto_opted) return toast.error('Cannot cancel auto opt-out (you are on leave)');
        await messAPI.cancelOptOut(existing._id);
        setOptOuts(o => o.filter(x => !(x.date === date && x.meal === meal)));
        toast.success('Meal booking restored');
      } else {
        const res = await messAPI.optOut({ date, meal, reason: 'not_needed' });
        setOptOuts(o => [...o, res.data.data]);
        toast.success('Opted out successfully');
      }
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setToggling(t => ({ ...t, [key]: false })); }
  };

  if (loading) return <div className="flex justify-center py-16"><Spinner /></div>;

  return (
    <div className="space-y-5">
      <Link to="/qr-scanner?mode=meal" className="btn-secondary w-fit">Scan meal QR</Link>
      <div className="card bg-amber-50 border border-amber-200 flex items-start gap-3">
        <Info size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-amber-800">Meal Opt-Out Rules</p>
          <p className="text-xs text-amber-700 mt-0.5">Toggle off meals you won't eat. Deadline: <strong>11:59 PM today</strong> for tomorrow's meals. If you're on approved leave, meals are automatically opted out.</p>
        </div>
      </div>

      {days.map(date => {
        const isToday = date === today;
        const isTomorrow = date === tomorrow;
        const canOptOut = date >= tomorrow;
        const dayMenu = menu[date];

        return (
          <div key={date} className={`card ${isToday ? 'ring-2 ring-primary-300' : ''}`}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="font-bold text-gray-800">{format(new Date(date), 'EEEE')}</p>
                <p className="text-xs text-gray-400">{format(new Date(date), 'dd MMM yyyy')}</p>
              </div>
              <div className="flex gap-1">
                {isToday && <span className="badge badge-purple">Today</span>}
                {isTomorrow && <span className="badge badge-blue">Tomorrow</span>}
                {!canOptOut && !isToday && <span className="badge badge-gray">Past</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {MEALS.map(meal => {
                const optedOut = isOptedOut(date, meal);
                const auto = isAutoOpted(date, meal);
                const key = `${date}-${meal}`;
                const menuText = dayMenu?.[meal]?.menu_text;

                return (
                  <div key={meal} className={`rounded-xl p-3 border transition-all ${optedOut ? 'bg-gray-50 border-gray-200 opacity-60' : 'bg-white border-slate-100'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-gray-700 capitalize">{meal}</span>
                      </div>
                      {canOptOut && !auto && (
                        <button onClick={() => toggleOptOut(date, meal)} disabled={toggling[key]}
                          className="transition-colors">
                          {toggling[key]
                            ? <Spinner size="sm" />
                            : optedOut
                              ? <ToggleLeft size={20} className="text-gray-400" />
                              : <ToggleRight size={20} className="text-primary-600" />
                          }
                        </button>
                      )}
                      {auto && <span className="badge badge-gray text-xs">On leave</span>}
                    </div>
                    <p className="text-xs text-gray-500 leading-relaxed">{menuText || 'Menu not set'}</p>
                    <p className="text-xs text-gray-400 mt-1">{MEAL_TIMES[meal]}</p>
                    {optedOut && <p className="text-xs text-red-500 mt-1 font-medium">Opted out</p>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Staff menu editor
function MenuEditor() {
  const [weekStart, setWeekStart] = useState(new Date().toISOString().split('T')[0]);
  const [menu, setMenu] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(weekStart), i).toISOString().split('T')[0]);

  const fetchMenu = () => {
    setLoading(true);
    messAPI.menu({ start_date: days[0], end_date: days[6] }).then(r => {
      const m = {};
      r.data.data.forEach(item => { if (!m[item.date]) m[item.date] = {}; m[item.date][item.meal] = item.menu_text; });
      setMenu(m);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchMenu(); }, [weekStart]);

  const handleSave = async () => {
    setSaving(true);
    const menus = [];
    days.forEach(date => MEALS.forEach(meal => { if (menu[date]?.[meal]) menus.push({ date, meal, menu_text: menu[date][meal] }); }));
    try { await messAPI.bulkMenu({ menus }); toast.success(`${menus.length} menu items saved`); }
    catch { toast.error('Failed to save menu'); }
    finally { setSaving(false); }
  };

  const setMeal = (date, meal, val) => setMenu(m => ({ ...m, [date]: { ...(m[date] || {}), [meal]: val } }));

  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-3">
        <button type="button" aria-label="Previous week" onClick={() => setWeekStart(addDays(new Date(weekStart), -7).toISOString().split('T')[0])} className="btn-secondary py-2 px-3"><ChevronLeft size={16} aria-hidden="true" /></button>
        <p className="flex-1 text-center text-sm font-semibold text-gray-700">Week of {format(new Date(weekStart), 'dd MMM yyyy')}</p>
        <button type="button" aria-label="Next week" onClick={() => setWeekStart(addDays(new Date(weekStart), 7).toISOString().split('T')[0])} className="btn-secondary py-2 px-3"><ChevronRight size={16} aria-hidden="true" /></button>
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? <Spinner size="sm" /> : <Save size={15} />} Save
        </button>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="card overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="table-head w-28">Day</th>
                {MEALS.map(m => <th key={m} className="table-head capitalize">{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map(date => (
                <tr key={date} className={`border-t border-gray-100 ${date === new Date().toISOString().split('T')[0] ? 'bg-slate-50' : ''}`}>
                  <td className="table-cell">
                    <p className="text-xs font-bold text-gray-700">{format(new Date(date), 'EEE')}</p>
                    <p className="text-xs text-gray-400">{format(new Date(date), 'dd MMM')}</p>
                  </td>
                  {MEALS.map(meal => (
                    <td key={meal} className="table-cell min-w-[140px]">
                      <textarea className="input text-xs py-1.5 resize-none" rows={2} placeholder={`${meal} menu...`}
                        value={menu[date]?.[meal] || ''} onChange={e => setMeal(date, meal, e.target.value)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Mess() {
  const { user, isRole } = useAuth();
  const canEdit = isRole('mess_admin', 'warden', 'college_admin', 'super_admin');
  const [tab, setTab] = useState(isRole('student', 'parent') ? 'menu' : 'editor');

  const tabs = [
    ...(isRole('student', 'parent') ? [{ id: 'menu', label: 'My meal menu' }] : []),
    ...(canEdit ? [{ id: 'editor', label: 'Edit Menu' }] : []),
  ];

  if (!tabs.length) return <div className="text-center py-20 text-gray-400">No access</div>;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Mess Management" subtitle={isRole('student') ? 'Your weekly menu & opt-outs' : 'Weekly menu editor'} />

      {tabs.length > 1 && (
        <div className="flex gap-1.5 bg-white rounded-2xl p-1.5 border border-slate-100 w-fit">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-2 rounded-md text-sm font-medium transition-all ${tab === t.id ? 'btn-selected' : 'text-gray-600 hover:bg-slate-50'}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'menu' && <StudentMessView />}
      {tab === 'editor' && <MenuEditor />}
    </div>
  );
}
