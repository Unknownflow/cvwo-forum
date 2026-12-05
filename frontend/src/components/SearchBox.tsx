import { InputAdornment, TextField } from "@mui/material";
import React from "react";
import SearchIcon from "@mui/icons-material/Search";

type Props = {
    searchTerm: string;
    setSearchTerm: React.Dispatch<React.SetStateAction<string>>;
    type: string;
    context?: string;
};

const SearchBox: React.FC<Props> = ({ searchTerm, setSearchTerm, type, context }) => (
    <TextField
        value={searchTerm}
        size="small"
        type="search"
        placeholder={`Search ${type}${context ? ` in ${context}` : ""}...`}
        onChange={(event) => setSearchTerm(event.target.value)}
        slotProps={{
            htmlInput: { "aria-label": `Search ${type}` },
            input: {
                startAdornment: (
                    <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                    </InputAdornment>
                ),
            },
        }}
        sx={{ flex: 1, minWidth: 0, "& .MuiInputBase-root": { minHeight: 48 } }}
    />
);

export default SearchBox;
