import SortOrder, { SortOptions } from "../types/SortOrder";
import { Box, FormControl, MenuItem, Select, SelectChangeEvent } from "@mui/material";
import React from "react";

type Props = {
    order: SortOrder;
    setOrder: React.Dispatch<React.SetStateAction<SortOrder>>;
    sortOptions: SortOptions[];
};

const SortButton: React.FC<Props> = ({ order, setOrder, sortOptions }) => {
    const handleOrderChange = (event: SelectChangeEvent) => setOrder(event.target.value as SortOrder);
    return (
        <FormControl size="small" sx={{ minWidth: 160 }}>
            <Select
                value={order}
                inputProps={{ "aria-label": "Sort by" }}
                onChange={handleOrderChange}
                sx={{ minHeight: 48 }}
                renderValue={(value) => (
                    <>
                        <Box component="span" sx={{ color: "text.secondary", mr: 1 }}>
                            Sort:
                        </Box>
                        {sortOptions.find((option) => option.value === value)?.label}
                    </>
                )}
            >
                {sortOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </Select>
        </FormControl>
    );
};

export default SortButton;
