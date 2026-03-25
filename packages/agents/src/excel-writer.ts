import ExcelJS from "exceljs";
import type { WeekPlan, DayPlan, PlanTask, ScheduleEntry } from "@weekly-planner/shared";
import { DAY_NAMES } from "@weekly-planner/shared";

export interface ExcelWriterOptions {
  outputPath: string;
  includeStatistics?: boolean;
  includeTaskDetails?: boolean;
}

export class ExcelWriter {
  private workbook: ExcelJS.Workbook;
  private options: ExcelWriterOptions;

  constructor(options: ExcelWriterOptions) {
    this.workbook = new ExcelJS.Workbook();
    this.options = {
      includeStatistics: true,
      includeTaskDetails: true,
      ...options,
    };
  }

  async write(weekPlan: WeekPlan): Promise<void> {
    // Create weekly view sheet
    this.createWeeklyViewSheet(weekPlan);

    // Create task details sheet
    if (this.options.includeTaskDetails) {
      this.createTaskDetailsSheet(weekPlan.tasks);
    }

    // Create statistics sheet
    if (this.options.includeStatistics) {
      this.createStatisticsSheet(weekPlan);
    }

    // Save the workbook
    await this.workbook.xlsx.writeFile(this.options.outputPath);
  }

  private createWeeklyViewSheet(weekPlan: WeekPlan): void {
    const sheet = this.workbook.addWorksheet("Weekly View");

    // Set column widths
    sheet.columns = [
      { header: "Time", key: "time", width: 10 },
      { header: "Monday", key: "monday", width: 20 },
      { header: "Tuesday", key: "tuesday", width: 20 },
      { header: "Wednesday", key: "wednesday", width: 20 },
      { header: "Thursday", key: "thursday", width: 20 },
      { header: "Friday", key: "friday", width: 20 },
      { header: "Saturday", key: "saturday", width: 20 },
      { header: "Sunday", key: "sunday", width: 20 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4472C4" },
    };
    headerRow.alignment = { horizontal: "center", vertical: "middle" };
    headerRow.height = 25;

    // Add date row
    const dateRow = sheet.addRow([
      "",
      ...weekPlan.days.map((d) => d.date),
    ]);
    dateRow.font = { italic: true, size: 9 };
    dateRow.alignment = { horizontal: "center" };

    // Create task lookup map
    const taskMap = new Map(weekPlan.tasks.map((t) => [t.id, t]));

    // Build schedule grid (6:00 to 22:00, 30-min slots)
    const timeSlots: string[] = [];
    for (let hour = 6; hour <= 22; hour++) {
      timeSlots.push(`${String(hour).padStart(2, "0")}:00`);
      if (hour < 22) {
        timeSlots.push(`${String(hour).padStart(2, "0")}:30`);
      }
    }

    // Add time slots and schedule entries
    for (const timeSlot of timeSlots) {
      const rowData: (string | null)[] = [timeSlot];

      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const day = weekPlan.days[dayIndex];
        const entry = this.findEntryAtTime(day.entries, timeSlot);

        if (entry) {
          const task = taskMap.get(entry.taskId);
          rowData.push(task?.title ?? entry.taskId);
        } else {
          rowData.push(null);
        }
      }

      const row = sheet.addRow(rowData);
      row.alignment = { vertical: "middle", wrapText: true };

      // Style time column
      row.getCell(1).font = { bold: true };
      row.getCell(1).alignment = { horizontal: "center" };

      // Color task cells
      for (let col = 2; col <= 8; col++) {
        const cell = row.getCell(col);
        if (cell.value) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE2EFDA" }, // Light green
          };
          cell.border = {
            top: { style: "thin" },
            left: { style: "thin" },
            bottom: { style: "thin" },
            right: { style: "thin" },
          };
        }
      }
    }

    // Add borders to all cells
    sheet.eachRow((row, rowNumber) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFD0D0D0" } },
          left: { style: "thin", color: { argb: "FFD0D0D0" } },
          bottom: { style: "thin", color: { argb: "FFD0D0D0" } },
          right: { style: "thin", color: { argb: "FFD0D0D0" } },
        };
      });
    });

    // Freeze panes
    sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 2 }];
  }

  private createTaskDetailsSheet(tasks: PlanTask[]): void {
    const sheet = this.workbook.addWorksheet("Task Details");

    sheet.columns = [
      { header: "ID", key: "id", width: 15 },
      { header: "Title", key: "title", width: 40 },
      { header: "Duration (min)", key: "duration", width: 15 },
      { header: "Deadline", key: "deadline", width: 20 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Status", key: "status", width: 12 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4472C4" },
    };
    headerRow.alignment = { horizontal: "center", vertical: "middle" };
    headerRow.height = 25;

    // Add task rows
    for (const task of tasks) {
      const row = sheet.addRow({
        id: task.id.slice(0, 12) + "...",
        title: task.title,
        duration: task.duration,
        deadline: task.deadline ? new Date(task.deadline).toLocaleDateString() : "-",
        priority: task.priority,
        status: task.status,
      });

      // Color priority cells
      const priorityCell = row.getCell(5);
      const priorityColors: Record<string, string> = {
        CRITICAL: "FFFF0000",
        HIGH: "FFFFC000",
        MEDIUM: "FF00B0F0",
        LOW: "FF92D050",
      };
      priorityCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: priorityColors[task.priority] ?? "FFFFFFFF" },
      };
    }

    // Add borders
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
        cell.alignment = { vertical: "middle" };
      });
    });

    sheet.views = [{ state: "frozen", ySplit: 1 }];
  }

  private createStatisticsSheet(weekPlan: WeekPlan): void {
    const sheet = this.workbook.addWorksheet("Statistics");

    sheet.columns = [
      { header: "Metric", key: "metric", width: 25 },
      { header: "Value", key: "value", width: 15 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4472C4" },
    };
    headerRow.alignment = { horizontal: "center", vertical: "middle" };
    headerRow.height = 25;

    // Add statistics
    const stats = weekPlan.statistics;
    const data = [
      { metric: "Total Tasks", value: stats.totalTasks },
      { metric: "Scheduled Tasks", value: stats.scheduledTasks },
      { metric: "Unscheduled Tasks", value: stats.unscheduledTasks },
      { metric: "Total Duration (hours)", value: Math.round(stats.totalMinutes / 60 * 10) / 10 },
      { metric: "Scheduled Duration (hours)", value: Math.round(stats.scheduledMinutes / 60 * 10) / 10 },
      { metric: "Occupancy Rate", value: `${stats.occupancyRate}%` },
      { metric: "", value: "" },
      { metric: "Week Start", value: weekPlan.weekStart },
      { metric: "Week End", value: weekPlan.weekEnd },
      { metric: "Generated At", value: new Date(weekPlan.createdAt).toLocaleString() },
    ];

    for (const item of data) {
      const row = sheet.addRow(item);
      row.getCell(1).font = { bold: true };
      row.alignment = { vertical: "middle" };
    }

    // Add borders
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.value) {
          cell.border = {
            top: { style: "thin" },
            left: { style: "thin" },
            bottom: { style: "thin" },
            right: { style: "thin" },
          };
        }
      });
    });
  }

  private findEntryAtTime(entries: ScheduleEntry[], timeSlot: string): ScheduleEntry | undefined {
    const [slotHour, slotMin] = timeSlot.split(":").map(Number);
    const slotMinutes = slotHour * 60 + slotMin;

    return entries.find((entry) => {
      const [startH, startM] = entry.startTime.split(":").map(Number);
      const [endH, endM] = entry.endTime.split(":").map(Number);
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      return slotMinutes >= startMinutes && slotMinutes < endMinutes;
    });
  }
}

export async function writeWeekPlanToExcel(
  weekPlan: WeekPlan,
  outputPath: string
): Promise<void> {
  const writer = new ExcelWriter({ outputPath });
  await writer.write(weekPlan);
}
