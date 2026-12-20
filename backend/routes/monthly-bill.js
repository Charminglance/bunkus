const express = require('express');
const router  = express.Router();
const XLSX    = require('xlsx');
const { MonthlyBillTemplate, MonthlyBill } = require('../models/MonthlyBill');
const { Student }           = require('../models/Student');
const { DailyAttendance }   = require('../models/Attendance');
const { Invoice, AccountsLedger } = require('../models/Operations');
const { protect, authorize, tenantGuard, collegeScope } = require('../middleware/auth');
const { notify }            = require('../utils/notify');
const upload                = require('../middleware/upload');

router.use(protect, tenantGuard);

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Get/Create bill template for college ─────────────────────────────────────
router.get('/template', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    let tpl = await MonthlyBillTemplate.findOne({ college_id: req.college_id });
    if (!tpl) {
      tpl = await MonthlyBillTemplate.create({
        college_id: req.college_id,
        room_rent_tiers: [
          { label: 'Standard', amount: 1500 },
          { label: 'Old Block', amount: 1300 },
          { label: 'Senior',   amount: 1200 },
          { label: 'Partial',  amount: 750  },
        ],
      });
    }
    res.json({ success: true, data: tpl });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Update bill template ──────────────────────────────────────────────────────
router.put('/template', authorize('college_admin','super_admin'), async (req, res) => {
  try {
    const tpl = await MonthlyBillTemplate.findOneAndUpdate(
      { college_id: req.college_id },
      { ...req.body, updated_at: new Date() },
      { upsert: true, new: true }
    );
    res.json({ success:true, data:tpl });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Generate monthly bills from DB attendance ─────────────────────────────────
// Calculates attendance from DailyAttendance, applies template rates, creates bills
router.post('/generate', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    const { month, year, hostel_id, override_attendance } = req.body;
    const college_id = req.college_id;

    if (!month || !year) return res.status(400).json({ success:false, message:'month and year required' });

    const tpl = await MonthlyBillTemplate.findOne({ college_id });
    if (!tpl) return res.status(400).json({ success:false, message:'Bill template not configured. Set it up first.' });

    // Get all active students
    const studentFilter = { college_id, is_active: true };
    if (hostel_id) studentFilter.hostel_id = hostel_id;
    const students = await Student.find(studentFilter).populate('user_id','name email _id').populate('room_id','room_number');

    // Date range for the month
    const startDate = `${year}-${String(month).padStart(2,'0')}-01`;
    const lastDay   = new Date(year, month, 0).getDate();
    const endDate   = `${year}-${String(month).padStart(2,'0')}-${lastDay}`;
    const month_label = `${MONTH_NAMES[month-1]} ${year}`;

    // Ensure ledger exists
    let ledger = await AccountsLedger.findOne({ college_id, name: 'Monthly Hostel Bill' });
    if (!ledger) {
      ledger = await AccountsLedger.create({ college_id, name: 'Monthly Hostel Bill', type: 'income' });
    }

    const results = { created: 0, updated: 0, skipped: 0, errors: [] };

    for (const student of students) {
      try {
        // Calculate attendance from DB (present days)
        let attendance = 0;
        if (override_attendance?.[student._id.toString()] !== undefined) {
          attendance = parseInt(override_attendance[student._id.toString()]);
        } else {
          const attRecords = await DailyAttendance.countDocuments({
            student_id: student._id,
            date: { $gte: startDate, $lte: endDate },
            status: 'present',
          });
          attendance = attRecords;
        }

        // Calculate room rent from student's room type
        let HRR = 1500; // default
        if (student.room_id) {
          // Could look up room_type for the student here
          HRR = 1500;
        }

        // Calculate charges
        const HMCH = attendance * tpl.HMCH_mess_charge_per_day;
        const total = (tpl.HCE_common_expense + tpl.HEC_establishment + HMCH + HRR + tpl.HSW_staff_wages + tpl.HELC_electricity + tpl.HTC_telephone);

        const billData = {
          college_id, student_id: student._id, hostel_id: student.hostel_id,
          month, year, month_label, attendance,
          HCE_common_expense: tpl.HCE_common_expense,
          HEC_establishment:  tpl.HEC_establishment,
          HMCH_mess_charge:   HMCH,
          HRR_room_rent:      HRR,
          HSW_staff_wages:    tpl.HSW_staff_wages,
          HELC_electricity:   tpl.HELC_electricity,
          HTC_telephone:      tpl.HTC_telephone,
          HEF_extra_fine:     0,
          HGCH_guest_charge:  0,
          total,
          generated_by: req.user._id,
        };

        // Upsert bill
        const existing = await MonthlyBill.findOne({ student_id: student._id, month, year });
        if (existing) {
          await MonthlyBill.findByIdAndUpdate(existing._id, billData);
          results.updated++;
        } else {
          const bill = await MonthlyBill.create(billData);
          results.created++;

          // Create Invoice
          const invoice = await Invoice.create({
            college_id, student_id: student._id,
            ledger_id: ledger._id,
            description: `Hostel bill for ${month_label}`,
            amount: total,
            due_date: new Date(year, month-1, tpl.last_date_without_fine),
            period: month_label,
            status: 'unpaid',
          });

          await MonthlyBill.findByIdAndUpdate(bill._id, { invoice_id: invoice._id });

          // Notify student
          if (student.user_id?._id) {
            await notify({
              to_user:    student.user_id._id,
              college_id,
              type:       'invoice_created',
              title:      `Monthly hostel bill for ${month_label}`,
              body:       `Your hostel bill for ${month_label} is ₹${total.toLocaleString('en-IN')}. Due by ${tpl.last_date_without_fine}${MONTH_NAMES[month-1].slice(0,3)}.`,
              link:       '/fees',
              email:      student.user_id?.email,
            });
          }
        }
      } catch(err) {
        results.errors.push({ student: student.reg_no, error: err.message });
        results.skipped++;
      }
    }

    res.json({ success:true, message:`Bills generated for ${month_label}`, data: results });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Upload Excel with admission_no + attendance to bulk generate ───────────────
// Excel format: admission_no | attendance_days | HEF (optional) | HGCH (optional) | HRR (optional)
router.post('/upload-excel', authorize('college_admin','super_admin','warden'), upload.spreadsheet.single('file'), async (req, res) => {
  try {
    const { month, year } = req.body;
    if (!month || !year) return res.status(400).json({ success:false, message:'month and year required' });
    if (!req.file) return res.status(400).json({ success:false, message:'Excel file required' });

    const college_id = req.college_id;
    if (!college_id) return res.status(400).json({ success:false, message:'Select a college before importing attendance' });
    const tpl = await MonthlyBillTemplate.findOne({ college_id });
    if (!tpl) return res.status(400).json({ success:false, message:'Configure bill template first' });

    const wb    = XLSX.read(req.file.buffer);
    const ws    = wb.Sheets[wb.SheetNames[0]];
    const rows  = XLSX.utils.sheet_to_json(ws, { defval: '' });

    const month_label = `${MONTH_NAMES[parseInt(month)-1]} ${year}`;
    const results = { created: 0, updated: 0, skipped: 0, not_found: [], errors: [] };

    let ledger = await AccountsLedger.findOne({ college_id, name: 'Monthly Hostel Bill' });
    if (!ledger) ledger = await AccountsLedger.create({ college_id, name: 'Monthly Hostel Bill', type: 'income' });

    for (const row of rows) {
      try {
        const admNo = (row['admission_no'] || row['Admission No'] || row['hostel_admission_no'] || '').toString().trim();
        const attendance = parseInt(row['attendance'] || row['Att'] || row['att'] || 0) || 0;
        const HEF  = parseFloat(row['HEF'] || 0) || 0;
        const HGCH = parseFloat(row['HGCH'] || 0) || 0;
        const HTC  = parseFloat(row['HTC'] || 0) || 0;

        if (!admNo) continue;

        // Find student by hostel_admission_no OR reg_no
        const student = await Student.findOne({
          college_id,
          $or: [{ hostel_admission_no: admNo }, { reg_no: admNo }],
        }).populate('user_id', 'name email _id');

        if (!student) { results.not_found.push(admNo); results.skipped++; continue; }

        // Get room rent from row or default
        const HRR = parseFloat(row['HRR'] || row['Room Rent'] || 1500) || 1500;

        const HMCH  = attendance * tpl.HMCH_mess_charge_per_day;
        const total = HEF + tpl.HCE_common_expense + tpl.HEC_establishment + HMCH + HGCH + HTC + HRR + tpl.HSW_staff_wages + tpl.HELC_electricity;

        const billData = {
          college_id, student_id: student._id, hostel_id: student.hostel_id,
          month: parseInt(month), year: parseInt(year), month_label, attendance,
          HEF_extra_fine: HEF, HCE_common_expense: tpl.HCE_common_expense,
          HEC_establishment: tpl.HEC_establishment, HMCH_mess_charge: HMCH,
          HGCH_guest_charge: HGCH, HTC_telephone: HTC, HRR_room_rent: HRR,
          HSW_staff_wages: tpl.HSW_staff_wages, HELC_electricity: tpl.HELC_electricity,
          total, generated_by: req.user._id,
        };

        const existing = await MonthlyBill.findOne({ student_id: student._id, month: parseInt(month), year: parseInt(year) });
        if (existing) {
          await MonthlyBill.findByIdAndUpdate(existing._id, billData);
          results.updated++;
        } else {
          const bill = await MonthlyBill.create(billData);

          const invoice = await Invoice.create({
            college_id, student_id: student._id, ledger_id: ledger._id,
            description: `Hostel bill for ${month_label}`,
            amount: total,
            due_date: new Date(parseInt(year), parseInt(month)-1, tpl.last_date_without_fine),
            period: month_label, status: 'unpaid',
          });

          await MonthlyBill.findByIdAndUpdate(bill._id, { invoice_id: invoice._id });

          if (student.user_id?._id) {
            await notify({
              to_user: student.user_id._id, college_id,
              type: 'invoice_created',
              title: `Monthly hostel bill for ${month_label}`,
              body: `Your hostel bill is ₹${total.toLocaleString('en-IN')}. Due by ${tpl.last_date_without_fine} ${MONTH_NAMES[parseInt(month)-1].slice(0,3)}.`,
              link: '/fees', email: student.user_id?.email,
            });
          }
          results.created++;
        }
      } catch(err) {
        results.errors.push({ row: row['admission_no'] || row['Admission No'], error: err.message });
      }
    }

    res.json({ success:true, message:`Upload complete for ${month_label}`, data: results });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Get monthly bill report (like the PDF) ────────────────────────────────────
router.get('/report', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    const { month, year, hostel_id } = req.query;
    if (!month || !year) return res.status(400).json({ success:false, message:'month and year required' });

    const filter = { college_id: req.college_id, month: parseInt(month), year: parseInt(year) };
    if (hostel_id) filter.hostel_id = hostel_id;

    const bills = await MonthlyBill.find(filter)
      .populate({ path:'student_id', populate:{ path:'user_id', select:'name' }, select:'reg_no hostel_admission_no user_id hostel_id room_id department year' })
      .populate('hostel_id', 'name')
      .sort({ 'student_id.reg_no': 1 });

    const summary = {
      total_students: bills.length,
      total_attendance: bills.reduce((a,b) => a + b.attendance, 0),
      total_amount: bills.reduce((a,b) => a + b.total, 0),
      total_mess: bills.reduce((a,b) => a + b.HMCH_mess_charge, 0),
      total_room_rent: bills.reduce((a,b) => a + b.HRR_room_rent, 0),
      paid_count: bills.filter(b => b.paid).length,
      unpaid_count: bills.filter(b => !b.paid).length,
    };

    res.json({ success:true, data: bills, summary, month_label: `${MONTH_NAMES[parseInt(month)-1]} ${year}` });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Export monthly bill report as Excel (matches PDF format) ─────────────────
router.get('/export', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    const { month, year, hostel_id } = req.query;
    if (!month||!year) return res.status(400).json({ success:false, message:'month and year required' });

    const filter = { college_id: req.college_id, month:parseInt(month), year:parseInt(year) };
    if (hostel_id) filter.hostel_id = hostel_id;

    const bills = await MonthlyBill.find(filter)
      .populate({ path:'student_id', populate:{ path:'user_id', select:'name' }, select:'reg_no hostel_admission_no user_id' })
      .sort({ 'student_id.reg_no': 1 });

    const month_label = `${MONTH_NAMES[parseInt(month)-1]} ${year}`;

    const rows = bills.map((b, i) => ({
      '#':            i + 1,
      'Name':         b.student_id?.user_id?.name || '',
      'Admission No': b.student_id?.hostel_admission_no || b.student_id?.reg_no || '',
      'Att':          b.attendance,
      'HEF':          b.HEF_extra_fine,
      'HCE':          b.HCE_common_expense,
      'HEC':          b.HEC_establishment,
      'HMCH':         b.HMCH_mess_charge,
      'HGCH':         b.HGCH_guest_charge,
      'HTC':          b.HTC_telephone,
      'HRR':          b.HRR_room_rent,
      'HSW':          b.HSW_staff_wages,
      'HELC':         b.HELC_electricity,
      'Total':        b.total,
      'Status':       b.paid ? 'PAID' : 'UNPAID',
    }));

    // Totals row
    const totals = {
      '#': '', 'Name': 'TOTAL', 'Admission No': '',
      'Att':  bills.reduce((a,b)=>a+b.attendance, 0),
      'HEF':  bills.reduce((a,b)=>a+b.HEF_extra_fine, 0),
      'HCE':  bills.reduce((a,b)=>a+b.HCE_common_expense, 0),
      'HEC':  bills.reduce((a,b)=>a+b.HEC_establishment, 0),
      'HMCH': bills.reduce((a,b)=>a+b.HMCH_mess_charge, 0),
      'HGCH': bills.reduce((a,b)=>a+b.HGCH_guest_charge, 0),
      'HTC':  bills.reduce((a,b)=>a+b.HTC_telephone, 0),
      'HRR':  bills.reduce((a,b)=>a+b.HRR_room_rent, 0),
      'HSW':  bills.reduce((a,b)=>a+b.HSW_staff_wages, 0),
      'HELC': bills.reduce((a,b)=>a+b.HELC_electricity, 0),
      'Total':bills.reduce((a,b)=>a+b.total, 0),
      'Status': '',
    };
    rows.push(totals);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch:4 },{ wch:30 },{ wch:16 },{ wch:5 },{ wch:8 },{ wch:6 },{ wch:6 },{ wch:8 },{ wch:8 },{ wch:6 },{ wch:8 },{ wch:8 },{ wch:8 },{ wch:10 },{ wch:8 }];
    XLSX.utils.book_append_sheet(wb, ws, `Bill_${month_label}`);

    // Legend sheet
    const legend = XLSX.utils.aoa_to_sheet([
      ['Code', 'Full Name', 'Type'],
      ['HEF',  'Hostel Extra Fine',          'Variable'],
      ['HCE',  'Common Expense',              'Fixed'],
      ['HEC',  'Establishment Charges',       'Fixed'],
      ['HMCH', 'Mess Charge (Att × Rate)',    'Variable'],
      ['HGCH', 'Guest Charge',               'Variable'],
      ['HTC',  'Hostel Telephone Charges',    'Fixed'],
      ['HRR',  'Room Rent',                  'Variable'],
      ['HSW',  'Hostel Staff Wages',          'Fixed'],
      ['HELC', 'Hostel Electricity Charges',  'Fixed'],
    ]);
    XLSX.utils.book_append_sheet(wb, legend, 'Legend');

    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition', `attachment; filename="hostel_bill_${month_label.replace(' ','_')}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Download Excel template for bulk upload ───────────────────────────────────
router.get('/upload-template', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    const headers = [['admission_no', 'attendance', 'HEF', 'HGCH', 'HTC', 'HRR']];
    const sample  = [['MESCEKT18133', 23, 0, 0, 0, 1500], ['MESCEK20333', 31, 0, 0, 0, 1500]];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers[0], ...sample]);
    ws['!cols'] = [{ wch:18 },{ wch:12 },{ wch:10 },{ wch:10 },{ wch:10 },{ wch:10 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Monthly Bill Upload');

    const notes = XLSX.utils.aoa_to_sheet([
      ['Column', 'Description', 'Required'],
      ['admission_no',  'Hostel admission number OR student reg no', 'YES'],
      ['attendance',    'Number of days present this month',          'YES'],
      ['HEF',           'Extra fine amount (leave 0 if none)',        'NO'],
      ['HGCH',          'Guest charge (leave 0 if none)',             'NO'],
      ['HTC',           'Telephone charges (usually 0)',              'NO'],
      ['HRR',           'Room rent override (leave 0 to use default)','NO'],
    ]);
    XLSX.utils.book_append_sheet(wb, notes, 'Instructions');

    const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="monthly_bill_upload_template.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── Mark bill as paid manually ────────────────────────────────────────────────
router.put('/:id/pay', authorize('college_admin','super_admin','warden'), async (req, res) => {
  try {
    const bill = await MonthlyBill.findOneAndUpdate({ _id: req.params.id, ...collegeScope(req) }, { paid: true, paid_at: new Date() }, { new: true });
    if (!bill) return res.status(404).json({ success: false, message: 'Monthly bill not found' });
    if (bill?.invoice_id) {
      await Invoice.findOneAndUpdate({ _id: bill.invoice_id, college_id: bill.college_id }, { status: 'paid', paid_amount: bill.total });
    }
    res.json({ success:true, data:bill });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;
