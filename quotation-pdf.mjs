const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 36
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

function pdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E]/g, (ch) => (ch === '·' ? '-' : ' '))
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrapText(text, maxChars) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines = []
  let current = ''
  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current)
        current = ''
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars))
      }
      continue
    }
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxChars) {
      current = candidate
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

function formatToday() {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, '0')
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const yyyy = now.getFullYear()
  return `${dd}-${mm}-${yyyy}`
}

function buildPdfDocument(pageStreams) {
  const objects = []
  const addObject = (body) => {
    objects.push(body)
    return objects.length
  }

  const fontRegularId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const fontBoldId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')

  const pageIds = []
  const pagesPlaceholderId = addObject('')

  for (const stream of pageStreams) {
    const contentId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesPlaceholderId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    )
    pageIds.push(pageId)
  }

  objects[pagesPlaceholderId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesPlaceholderId} 0 R >>`)

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  const bytes = new Uint8Array(pdf.length)
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff
  }
  return new Blob([bytes], { type: 'application/pdf' })
}

export function createQuotationRequestPdf({ reference, project, vendor, email, whatsapp, materials }) {
  const pages = []
  let cmds = []
  let y = PAGE_HEIGHT - MARGIN

  const rect = (x, topY, w, h, fillGray = null) => {
    const bottomY = topY - h
    if (fillGray !== null) {
      cmds.push(`q ${fillGray} g ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`)
    }
    cmds.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`)
  }
  const line = (x1, y1, x2, y2) => {
    cmds.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`)
  }
  const text = (str, x, posY, { bold = false, size = 9.5 } = {}) => {
    const font = bold ? '/F2' : '/F1'
    cmds.push(`BT ${font} ${size} Tf ${x.toFixed(2)} ${posY.toFixed(2)} Td (${pdfText(str)}) Tj ET`)
  }

  const cols = [
    { label: 'Sr.No.', width: 38, align: 'center' },
    { label: 'SKU', width: 120, align: 'left' },
    { label: 'Description', width: 193, align: 'left' },
    { label: 'Qty/Card', width: 55, align: 'right' },
    { label: 'Required Qty', width: 67, align: 'right' },
    { label: 'Rate (INR)', width: 50, align: 'center' },
  ]
  const tableWidth = cols.reduce((sum, col) => sum + col.width, 0)

  const drawTableHeader = () => {
    const headerH = 24
    rect(MARGIN, y, tableWidth, headerH, 0.95)
    let cx = MARGIN
    for (let i = 0; i < cols.length; i++) {
      if (i > 0) line(cx, y, cx, y - headerH)
      const col = cols[i]
      const tx = col.align === 'right' ? cx + col.width - 5 - col.label.length * 4.5 : cx + 5
      text(col.label, Math.max(cx + 3, tx), y - 15.5, { bold: true, size: 8.5 })
      cx += col.width
    }
    y -= headerH
  }

  const startNewPage = () => {
    pages.push(cmds.join('\n'))
    cmds = ['0.75 w 0 0 0 RG 0 0 0 rg']
    y = PAGE_HEIGHT - MARGIN
    drawTableHeader()
  }

  cmds.push('0.75 w 0 0 0 RG 0 0 0 rg')

  // Company header box
  const companyBoxH = 56
  rect(MARGIN, y, tableWidth, companyBoxH)
  text('NEUROLINX', MARGIN + 185, y - 22, { bold: true, size: 18 })
  text('Neurolinx Global Private Limited', MARGIN + 170, y - 37, { bold: true, size: 9.5 })
  text('Quotation Request for BOM Materials', MARGIN + 175, y - 49, { size: 8.5 })
  y -= companyBoxH

  // Title bar
  const titleH = 20
  rect(MARGIN, y, tableWidth, titleH, 0.93)
  text('QUOTATION REQUEST', MARGIN + 206, y - 13.5, { bold: true, size: 10 })
  y -= titleH

  // TO & RFQ metadata box
  const leftW = 305
  const rightW = tableWidth - leftW
  const toLines = [
    vendor?.name || '',
    vendor?.code ? `Code: ${vendor.code}` : '',
    email ? `Email: ${email}` : '',
    whatsapp ? `WhatsApp/Phone: ${whatsapp}` : '',
    ...(vendor?.address ? wrapText(`Address: ${vendor.address}`, 48) : []),
  ].filter(Boolean)

  const rightLines = [
    `BOM REF: ${reference}`,
    `DATE: ${formatToday()}`,
    ...(project ? wrapText(`PROJECT: ${project}`, 34) : []),
  ]

  const metaRows = Math.max(toLines.length + 1, rightLines.length)
  const metaH = Math.max(66, metaRows * 13 + 14)
  rect(MARGIN, y, tableWidth, metaH)
  line(MARGIN + leftW, y, MARGIN + leftW, y - metaH)

  text('TO:', MARGIN + 6, y - 14, { bold: true, size: 9 })
  toLines.forEach((lineStr, idx) => {
    text(lineStr, MARGIN + 18, y - 27 - idx * 13, { bold: idx === 0, size: 9 })
  })

  rightLines.forEach((lineStr, idx) => {
    text(lineStr, MARGIN + leftW + 8, y - 16 - idx * 14, { bold: true, size: 8.8 })
  })
  y -= metaH

  // Table header
  drawTableHeader()

  // Table rows
  materials.forEach((entry, index) => {
    const skuLines = wrapText(entry.sku || '-', 19)
    const descLines = wrapText(entry.name || '-', 32)
    const lineCount = Math.max(skuLines.length, descLines.length, 1)
    const rowH = Math.max(22, lineCount * 12 + 10)

    if (y - rowH < MARGIN + 34) {
      startNewPage()
    }

    rect(MARGIN, y, tableWidth, rowH)
    let cx = MARGIN
    for (let i = 1; i < cols.length; i++) {
      cx += cols[i - 1].width
      line(cx, y, cx, y - rowH)
    }

    const sr = `${index + 1}.`
    text(sr, MARGIN + 12, y - 14, { bold: true, size: 9 })

    skuLines.forEach((l, li) => {
      text(l, MARGIN + cols[0].width + 5, y - 14 - li * 12, { size: 8.5 })
    })
    descLines.forEach((l, li) => {
      text(l, MARGIN + cols[0].width + cols[1].width + 5, y - 14 - li * 12, { size: 9 })
    })

    const qtyCard = String(entry.qtyPerCard ?? '-')
    const qtyCardX = MARGIN + cols[0].width + cols[1].width + cols[2].width + cols[3].width - 6 - qtyCard.length * 4.8
    text(qtyCard, Math.max(MARGIN + cols[0].width + cols[1].width + cols[2].width + 4, qtyCardX), y - 14, { size: 9 })

    const reqQty = String(entry.quantity ?? '-')
    const reqQtyX = MARGIN + cols[0].width + cols[1].width + cols[2].width + cols[3].width + cols[4].width - 6 - reqQty.length * 5
    text(reqQty, Math.max(MARGIN + cols[0].width + cols[1].width + cols[2].width + cols[3].width + 4, reqQtyX), y - 14, { bold: true, size: 9 })

    y -= rowH
  })

  // Footer note
  if (y - 30 < MARGIN) {
    pages.push(cmds.join('\n'))
    cmds = ['0.75 w 0 0 0 RG 0 0 0 rg']
    y = PAGE_HEIGHT - MARGIN
  }
  text('Please share your best quotation with unit rates, lead time, and taxes.', MARGIN + 4, y - 18, { size: 8.5 })
  text('Authorized by: Neurolinx Global Private Limited', MARGIN + 4, y - 31, { bold: true, size: 8.5 })

  pages.push(cmds.join('\n'))
  return buildPdfDocument(pages)
}

export function downloadQuotationPdf(options) {
  const blob = createQuotationRequestPdf(options)
  const safeRef = String(options.reference ?? 'RFQ').replace(/[^A-Za-z0-9_-]+/g, '-')
  const safeVendor = String(options.vendor?.code || options.vendor?.name || 'vendor').replace(/[^A-Za-z0-9_-]+/g, '-')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `Quotation-Request-${safeRef}-${safeVendor}.pdf`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
