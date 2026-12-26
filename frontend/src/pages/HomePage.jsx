import React from 'react';
import { Link } from 'react-router-dom';
import { 
  ArrowRight, Utensils, Heart, ShieldCheck, 
  Zap, Package, CheckCircle, Smartphone 
} from 'lucide-react';
import ImpactCounter from '../components/ImpactCounter';

const FeatureItem = ({ text }) => (
  <li className="flex items-start gap-3 text-slate-600 dark:text-slate-400">
    <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
    <span>{text}</span>
  </li>
);

const RoleCard = ({ title, description, icon: Icon, features, link, linkText, color }) => (
  <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col h-full hover:border-emerald-500/50 transition-all duration-300">
    <div className={`w-16 h-16 rounded-2xl bg-${color}-100 dark:bg-${color}-900/20 text-${color}-600 dark:text-${color}-400 flex items-center justify-center mb-6`}>
      <Icon className="w-10 h-10" />
    </div>
    <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">{title}</h3>
    <p className="text-slate-600 dark:text-slate-400 mb-8 leading-relaxed">{description}</p>
    <ul className="space-y-4 mb-10 flex-1">
      {features.map((f, i) => <FeatureItem key={i} text={f} />)}
    </ul>
    <Link 
      to={link} 
      className={`w-full py-4 rounded-xl text-center font-bold text-lg transition-all flex items-center justify-center gap-2 ${
        color === 'emerald' 
          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-200 dark:shadow-none' 
          : 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white shadow-lg'
      }`}
    >
      {linkText} <ArrowRight className="w-5 h-5" />
    </Link>
  </div>
);

const HomePage = () => {
  return (
    <div className="overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Hero Section */}
      <section className="relative pt-20 pb-32 px-4">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[600px] bg-gradient-to-b from-emerald-50/50 to-transparent dark:from-emerald-900/10 pointer-events-none"></div>
        <div className="container mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-sm font-bold mb-8 animate-in fade-in slide-in-from-top-4">
            <Zap className="w-4 h-4" /> Powered by Fairness CP-SAT Optimization
          </div>
          <h1 className="text-5xl md:text-7xl font-black text-slate-900 dark:text-white mb-6 leading-tight max-w-4xl mx-auto tracking-tight">
            Zero Food Waste. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-500">Fair Allocation.</span>
          </h1>
          <p className="text-xl md:text-2xl text-slate-600 dark:text-slate-400 mb-12 max-w-2xl mx-auto leading-relaxed">
            The intelligent marketplace connecting restaurants and hotels with local NGOs using advanced optimization for equitable distribution.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/register" className="w-full sm:w-auto px-10 py-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-lg shadow-2xl shadow-emerald-200 dark:shadow-none transition-all transform hover:scale-105 active:scale-95">
              Join the Network
            </Link>
            <Link to="/login" className="w-full sm:w-auto px-10 py-5 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl font-bold text-lg border border-slate-200 dark:border-slate-800 transition-all hover:bg-slate-50 dark:hover:bg-slate-800">
              Sign In to Portal
            </Link>
          </div>
        </div>
      </section>

      {/* Impact Strip */}
      <ImpactCounter />

      {/* Workflow Section */}
      <section className="py-32 px-4 bg-white dark:bg-slate-900">
        <div className="container mx-auto">
          <div className="text-center mb-20">
            <h2 className="text-4xl font-bold text-slate-900 dark:text-white mb-4">How Fair-Food Works</h2>
            <p className="text-slate-500 dark:text-slate-400 text-lg max-w-2xl mx-auto">
              A transparent, high-trust process designed for rapid surplus redistribution.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-12 relative">
            <div className="absolute top-1/2 left-0 w-full h-0.5 bg-slate-100 dark:bg-slate-800 -translate-y-1/2 hidden md:block"></div>
            
            {[
              { 
                step: '01', 
                icon: Utensils, 
                title: 'Providers Post Surplus', 
                desc: 'Restaurants and hotels list available meals with expiry windows and pickup info.' 
              },
              { 
                step: '02', 
                icon: ShieldCheck, 
                title: 'Intelligent Matching', 
                desc: 'Our CP-SAT engine matches batches to eligible NGOs based on proximity, need, and fairness.' 
              },
              { 
                step: '03', 
                icon: Smartphone, 
                title: 'Verified OTP Pickup', 
                desc: 'Takers confirm pickup via a secure 4-digit OTP handover for real-time audit logs.' 
              }
            ].map((item, idx) => (
              <div key={idx} className="relative z-10 flex flex-col items-center text-center group">
                <div className="w-20 h-20 rounded-3xl bg-white dark:bg-slate-800 border-4 border-slate-50 dark:border-slate-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-8 shadow-xl group-hover:bg-emerald-600 group-hover:text-white transition-all duration-300">
                  <item.icon className="w-10 h-10" />
                </div>
                <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mb-2">{item.step}</div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">{item.title}</h3>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role Cards Section */}
      <section className="py-32 px-4">
        <div className="container mx-auto">
          <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto">
            <RoleCard 
              title="For Food Providers"
              description="Reduce waste disposal costs and give back to your local community with minimal effort."
              icon={Package}
              color="emerald"
              link="/provider"
              linkText="Enter Provider Portal"
              features={[
                "Post surplus in under 60 seconds",
                "Automated NGO matching & claims",
                "Secure OTP-based handover audit",
                "Detailed tax-ready donation reports"
              ]}
            />
            <RoleCard 
              title="For Food Takers"
              description="Get access to high-quality surplus food. Our fairness engine ensures every NGO gets a fair share."
              icon={Heart}
              color="slate"
              link="/taker"
              linkText="Enter Taker Portal"
              features={[
                "Real-time alerts for nearby surplus",
                "Fairness-guaranteed allocation",
                "Mobile-friendly volunteer OTP system",
                "Impact metrics for your beneficiaries"
              ]}
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-20 px-4 border-t border-slate-800">
        <div className="container mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-12">
            <div className="flex items-center gap-2 text-2xl font-black text-emerald-400">
              <Utensils className="w-8 h-8" />
              <span>Fair-Food</span>
            </div>
            <div className="flex gap-8 font-bold text-sm">
              <Link to="/" className="hover:text-white transition-colors">Home</Link>
              <Link to="/provider" className="hover:text-white transition-colors">Provider Portal</Link>
              <Link to="/taker" className="hover:text-white transition-colors">Taker Portal</Link>
              <Link to="/admin" className="hover:text-white transition-colors">Admin Console</Link>
            </div>
          </div>
          <div className="text-center pt-12 border-t border-slate-800/50">
            <p className="text-sm">
              &copy; 2026 Fair-Food Redistribution Platform. Build for the Sustainable Cities Hackathon.
              <br />
              No food wasted, no hunger left.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
