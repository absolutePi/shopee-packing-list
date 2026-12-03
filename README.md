# Shopee Packing List

A web app that turns Shopee's daily "To Ship" export into a short, readable packing list that staff can paste into LINE in seconds.

## The problem
Every day, my mom wrote out each pending Shopee order by hand on her phone so the staff knew what to pack. On peak days with ads, that was 40–50 orders. It was slow, and mistakes led to wrong or missed shipments. The staff don't have computers, so the result had to work on a phone and in LINE.

## How it works
1. Download the "To Ship" file from Shopee Seller Centre.
2. Upload it to the web app.
3. `Code.gs` reads the order, product, option and quantity columns, groups items by order, and replaces Shopee's long SEO product titles with short names from a Mapping sheet. It checks longer titles first so similar products don't get mixed up.
4. Choose what to include:
   - **Skip printed orders:** shows only orders that haven't been packed yet.
   - **Include all orders:** shows every order so far today, printed or not.
5. One tap copies the list to paste into the staff's LINE group.

## Built with
- Google Apps Script (JavaScript): backend logic
- HTML, CSS, JavaScript: mobile-friendly page
- Google Sheets: Mapping table (long title → short name)

Built with help from AI tools. I designed the workflow, tested it on real orders, and maintain it.

## Impact
Used daily by our shop's staff. Cuts the packing list from up to ten minutes of writing and checking by hand to under a minute.
