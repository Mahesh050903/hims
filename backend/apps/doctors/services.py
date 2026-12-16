from datetime import date, datetime, timedelta
from typing import List, Dict
from apps.doctors.models import Doctor, DoctorAvailability


def generate_slots_for_date(doctor: Doctor, target_date: date) -> List[Dict]:
    """
    Generate available and booked time slots for a doctor on a given date
    based on DoctorAvailability windows and existing non-cancelled appointments.
    """
    from apps.appointments.models import Appointment

    weekday = target_date.weekday()
    windows = DoctorAvailability.objects.filter(
        doctor=doctor,
        day_of_week=weekday,
        is_active=True,
    ).order_by("start_time")

    booked_slots = set(
        Appointment.objects.filter(
            doctor=doctor,
            appointment_date=target_date,
        )
        .exclude(status=Appointment.Status.CANCELLED)
        .values_list("time_slot", flat=True)
    )

    slots: List[Dict] = []
    seen = set()
    for window in windows:
        current_dt = datetime.combine(target_date, window.start_time)
        end_dt = datetime.combine(target_date, window.end_time)
        step = timedelta(minutes=window.slot_duration_minutes or 30)
        while current_dt + step <= end_dt:
            slot_time = current_dt.time()
            slot_str = slot_time.strftime("%H:%M")
            if slot_str not in seen:
                seen.add(slot_str)
                slots.append(
                    {
                        "time": slot_str,
                        "is_available": slot_time not in booked_slots,
                        "is_booked": slot_time in booked_slots,
                    }
                )
            current_dt += step
    return slots


def is_slot_within_doctor_availability(doctor: Doctor, target_date: date, slot_time) -> bool:
    """Verify whether the requested date and time slot matches an active DoctorAvailability window."""
    slots = generate_slots_for_date(doctor, target_date)
    target_str = slot_time.strftime("%H:%M")
    return any(s["time"] == target_str for s in slots)
