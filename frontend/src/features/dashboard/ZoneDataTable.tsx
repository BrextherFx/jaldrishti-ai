import * as React from 'react'
import {
  flexRender,
  type ColumnVisibilityState,
  type SortingState,
} from '@tanstack/react-table'
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy'
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Crosshair,
  MapPin,
  MoreVertical,
  Sliders,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input, SelectNative, Tabs, TabsList, TabsTrigger } from '@/components/ui/controls'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn, formatNum } from '@/lib/utils'
import type { ZoneSummary } from '@/types'

const COLUMN_LABELS: Record<string, string> = {
  name: 'Distribution Zone',
  status: 'Status',
  predicted_demand: 'Forecast Demand',
  allocated_supply: 'LP Supply',
  tank_level_pct: 'Tank Reserve',
  distribution_loss_pct: 'Loss Indicator',
}

interface ZoneDataTableProps {
  zones: ZoneSummary[]
  onInspectZone: (zoneId: string) => void
}

export function ZoneDataTable({ zones, onInspectZone }: ZoneDataTableProps) {
  const navigate = useNavigate()
  const [tab, setTab] = React.useState<'all' | 'attention' | 'priority'>('all')
  const [globalFilter, setGlobalFilter] = React.useState('')
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnVisibility, setColumnVisibility] = React.useState<ColumnVisibilityState>({})
  const [rowSelection, setRowSelection] = React.useState({})

  const filteredData = React.useMemo(() => {
    if (tab === 'attention') {
      return zones.filter((z) => z.status !== 'normal' || z.active_anomalies > 0 || z.unmet_demand > 0.1)
    }
    if (tab === 'priority') {
      return zones.filter((z) => z.priority_weight >= 0.8)
    }
    return zones
  }, [zones, tab])

  const attentionCount = React.useMemo(
    () => zones.filter((z) => z.status !== 'normal' || z.active_anomalies > 0 || z.unmet_demand > 0.1).length,
    [zones],
  )
  const priorityCount = React.useMemo(
    () => zones.filter((z) => z.priority_weight >= 0.8).length,
    [zones],
  )

  const columns = React.useMemo<LegacyColumnDef<ZoneSummary>[]>(
    () => [
      {
        id: 'select',
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate')
            }
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
            aria-label="Select all zones"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(!!v)}
            aria-label={`Select ${row.original.code}`}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: 'name',
        header: 'Distribution Zone',
        cell: ({ row }) => (
          <button
            onClick={() => onInspectZone(row.original.id)}
            className="text-left hover:underline cursor-pointer"
          >
            <div className="font-medium text-foreground">
              <span className="font-mono-num text-xs text-cyan-500 mr-1.5">
                {row.original.code}
              </span>
              {row.original.name.replace(' (Synthetic)', '')}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Pop. est. {row.original.population_estimate.toLocaleString('en-IN')} · Priority{' '}
              {row.original.priority_weight.toFixed(2)}
            </div>
          </button>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const st = row.original.status
          return (
            <Badge
              variant={
                st === 'critical' ? 'danger' : st === 'warning' ? 'warning' : 'success'
              }
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  st === 'critical'
                    ? 'bg-red-500'
                    : st === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500',
                )}
              />
              {st === 'normal' ? 'Nominal' : st === 'warning' ? 'Attention' : 'Critical'}
            </Badge>
          )
        },
      },
      {
        accessorKey: 'predicted_demand',
        header: ({ column }) => (
          <button
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
          >
            Forecast Demand
            <ArrowUpDown className="size-3" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-mono-num font-medium">
            {formatNum(row.original.predicted_demand)} m³/hr
          </span>
        ),
      },
      {
        accessorKey: 'allocated_supply',
        header: 'LP Supply',
        cell: ({ row }) => (
          <span className="font-mono-num text-sky-500 font-medium">
            {formatNum(row.original.allocated_supply)} m³/hr
          </span>
        ),
      },
      {
        accessorKey: 'tank_level_pct',
        header: 'Tank Reserve',
        cell: ({ row }) => (
          <span className="font-mono-num">{formatNum(row.original.tank_level_pct)}%</span>
        ),
      },
      {
        accessorKey: 'distribution_loss_pct',
        header: 'Loss Indicator',
        cell: ({ row }) => (
          <span
            className={cn(
              'font-mono-num',
              row.original.distribution_loss_pct > 14 ? 'text-amber-500 font-semibold' : '',
            )}
          >
            {formatNum(row.original.distribution_loss_pct)}%
          </span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7">
                <MoreVertical className="size-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => onInspectZone(row.original.id)}>
                <MapPin className="size-3.5" />
                Focus on Network Map
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/allocation')}>
                <Sliders className="size-3.5" />
                Configure Allocation
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/leaks')}>
                <Crosshair className="size-3.5" />
                Inspect Pipe Hydraulics
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [navigate, onInspectZone],
  )

  const table = useLegacyTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageIndex: 0, pageSize: 8 },
    },
  })

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => setTab(v as 'all' | 'attention' | 'priority')}
      className="flex w-full flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="all">
            All Zones
            <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
              {zones.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="attention">
            Attention Needed
            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
              {attentionCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="priority">
            High Priority
            <Badge variant="cyan" className="px-1.5 py-0 text-[10px]">
              {priorityCount}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={globalFilter ?? ''}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Search zones..."
            className="h-8 w-44 sm:w-56 text-xs"
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3 className="size-3.5" />
                <span className="hidden lg:inline">Customize Columns</span>
                <span className="lg:hidden">Columns</span>
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {table
                .getAllColumns()
                .filter((col) => col.getCanHide())
                .map((col) => (
                  <DropdownMenuCheckboxItem
                    key={col.id}
                    className="text-xs"
                    checked={col.getIsVisible()}
                    onCheckedChange={(v) => col.toggleVisibility(!!v)}
                  >
                    {COLUMN_LABELS[col.id] ?? col.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={() => navigate('/allocation')}>
            <Sliders className="size-3.5" />
            <span className="hidden sm:inline">Optimise Zones</span>
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/50">
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id} className="px-2.5 text-xs">
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && 'selected'}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="px-2.5 py-2.5 text-xs">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-xs text-muted-foreground">
                  No distribution zones match this filter.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div>
          {table.getFilteredSelectedRowModel().rows.length} of{' '}
          {table.getFilteredRowModel().rows.length} zone(s) selected
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2">
            <span>Rows per page</span>
            <SelectNative
              value={String(table.getState().pagination.pageSize)}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="h-7 w-16 text-xs"
            >
              {[4, 8, 12].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="font-mono-num">
            Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="size-7"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronsLeft className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-7"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-7"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <ChevronRight className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-7"
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
            >
              <ChevronsRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </Tabs>
  )
}
