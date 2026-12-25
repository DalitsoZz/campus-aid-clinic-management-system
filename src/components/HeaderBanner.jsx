import React from 'react'

export default function HeaderBanner({ title, subtitle, icon: Icon, image, badge = null, children }) {
    const hasImage = Boolean(image)

    return (
        <div className="relative mb-5 sm:mb-7 overflow-hidden rounded-2xl sm:rounded-3xl border border-white/80 shadow-[0_10px_35px_rgba(15,23,42,0.08)]">
            {hasImage ? (
                <div
                    className="relative min-h-[6.5rem] sm:min-h-[7.5rem] bg-cover bg-center p-4 sm:p-6 text-white flex items-center"
                    style={{ backgroundImage: `url("${image}")` }}
                >
                    {/* Multi-layered rich cinematic gradient & glass overlay */}
                    <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/80 to-cyan-950/70 backdrop-blur-[2px]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-white/10" />
                    
                    {/* Left neon accent border */}
                    <div className="absolute inset-y-0 left-0 w-2 bg-gradient-to-b from-cyan-400 via-sky-400 to-sky-400 shadow-[0_0_12px_rgba(45,212,191,0.6)]" />

                    <div className="relative z-10 flex w-full flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pl-1 sm:pl-2">
                        <div className="flex items-center gap-3.5 sm:gap-4">
                            <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white shadow-lg backdrop-blur-md ring-2 ring-white/10">
                                {Icon ? <Icon className="h-6 w-6 sm:h-7 sm:w-7 text-cyan-300 drop-shadow" /> : null}
                            </div>

                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-white drop-shadow-md">
                                        {title}
                                    </h1>
                                    {badge && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/25 border border-cyan-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-sm">
                                            {badge}
                                        </span>
                                    )}
                                </div>
                                {subtitle && (
                                    <p className="mt-1 text-xs sm:text-sm font-medium text-slate-200/90 line-clamp-2 drop-shadow-sm">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        </div>

                        {children && (
                            <div className="shrink-0 flex items-center gap-2">
                                {children}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="relative min-h-[5.5rem] bg-gradient-to-r from-cyan-50/70 via-white to-slate-50 p-4 sm:p-5 md:p-6 border-b border-slate-200/80">
                    <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-cyan-500 to-sky-600" />

                    <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-4 pl-1">
                        <div className="flex items-center gap-3 sm:gap-4">
                            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl border border-cyan-200/80 bg-cyan-50 text-cyan-700 shadow-xs">
                                {Icon ? <Icon className="h-5 w-5 sm:h-6 sm:w-6" /> : null}
                            </div>

                            <div className="min-w-0 flex-1">
                                <h1 className="text-lg sm:text-2xl font-bold leading-tight text-slate-900">
                                    {title}
                                </h1>
                                {subtitle && (
                                    <p className="mt-0.5 text-xs sm:text-sm text-slate-600 line-clamp-2 sm:line-clamp-none">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        </div>
                        {children && (
                            <div className="shrink-0">
                                {children}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
