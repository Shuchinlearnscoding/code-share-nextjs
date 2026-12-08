'use client';

import { useEffect, useMemo, useState } from 'react';
import { hasSeenTour, markTourSeen } from '@/lib/authStore';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import './DemoTour.css';

const SELECTORS = [
    '[data-tour="add-code"]',
    '[data-tour="stats"]',
    '[data-tour="actions"]',
];

// The buttons step 3 points at only exist once there is a code card, so it
// falls back to the (empty) list where they will appear.
const FALLBACK_SELECTORS = { 2: '[data-tour="codes-list"]' };

export default function DemoTour({ trigger = 0, codeCount = 0 }) {
    const { t } = useLanguage();
    const tour = t('tour');
    const steps = useMemo(
        () => SELECTORS.map((selector, i) => ({
            selector,
            fallback: FALLBACK_SELECTORS[i],
            ...tour.steps[i],
        })),
        [tour]
    );
    const [active, setActive] = useState(false);
    const [stepIndex, setStepIndex] = useState(0);
    const [rect, setRect] = useState(null);

    useEffect(() => {
        if (!hasSeenTour()) {
            // localStorage is only readable after mount, so this first run has
            // to happen in an effect.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setActive(true);
        }
    }, []);

    useEffect(() => {
        if (trigger > 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setStepIndex(0);
            setActive(true);
        }
    }, [trigger]);

    useEffect(() => {
        if (!active) return undefined;

        const { selector, fallback } = steps[stepIndex];
        const target = document.querySelector(selector)
            || (fallback && document.querySelector(fallback));
        if (!target) {
            // Never leave the highlight sitting on the previous step's element.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setRect(null);
            return undefined;
        }

        target.scrollIntoView({ behavior: 'smooth', block: 'center' });

        const update = () => setRect(target.getBoundingClientRect());
        update();
        const timer = setTimeout(update, 320);

        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
        // codeCount: re-measure if the cards arrive while a step is showing.
    }, [active, stepIndex, steps, codeCount]);

    const finish = () => {
        markTourSeen();
        setActive(false);
    };

    const handleNext = () => {
        if (stepIndex < steps.length - 1) {
            setStepIndex((i) => i + 1);
        } else {
            finish();
        }
    };

    if (!active) return null;

    const step = steps[stepIndex];
    const padding = 8;

    const highlightStyle = rect
        ? {
            top: rect.top - padding,
            left: rect.left - padding,
            width: rect.width + padding * 2,
            height: rect.height + padding * 2,
        }
        : { opacity: 0 };

    const tooltipWidth = 300;
    const tooltipStyle = rect
        ? {
            top: Math.min(rect.bottom + 16, (typeof window !== 'undefined' ? window.innerHeight : 800) - 200),
            left: Math.min(Math.max(rect.left, 16), (typeof window !== 'undefined' ? window.innerWidth : 400) - tooltipWidth - 16),
        }
        : { opacity: 0 };

    return (
        <div className="tour-root">
            <button type="button" className="tour-skip-global" onClick={finish}>
                {tour.skip}
            </button>

            <div className="tour-highlight" style={highlightStyle} />

            <div className="tour-tooltip" style={{ ...tooltipStyle, width: tooltipWidth }}>
                <span className="tour-step-badge">{stepIndex + 1} / {steps.length}</span>
                <h4>{step.title}</h4>
                <p>{codeCount === 0 && step.emptyText ? step.emptyText : step.text}</p>
                <div className="tour-actions">
                    <button type="button" className="tour-btn-skip" onClick={finish}>{tour.skipShort}</button>
                    <button type="button" className="tour-btn-next" onClick={handleNext}>
                        {stepIndex < steps.length - 1 ? tour.next : tour.finish}
                    </button>
                </div>
            </div>
        </div>
    );
}
