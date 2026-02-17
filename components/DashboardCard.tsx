
import React from 'react';

interface DashboardCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  colorClass?: string;
}

const DashboardCard: React.FC<DashboardCardProps> = ({ label, value, icon, colorClass = "bg-white" }) => {
  return (
    <div className={`${colorClass} p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col justify-between transition-all hover:shadow-md`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-slate-500 uppercase tracking-wider">{label}</span>
        {icon && <div className="text-slate-400">{icon}</div>}
      </div>
      <div className="text-3xl font-bold text-slate-800">{value}</div>
    </div>
  );
};

export default DashboardCard;
